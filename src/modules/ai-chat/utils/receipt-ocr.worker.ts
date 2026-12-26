import { createWorker, OEM } from "tesseract.js";
import corePath from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import vietnameseDataPath from "@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz?url";

export type ReceiptOcrWorkerRequest = { id: number; type: "recognize"; buffer: ArrayBuffer; mime: string };

export type ReceiptOcrWorkerResponse =
  | { id: number; type: "text"; text: string }
  | { id: number; type: "error"; message: string }
  | { type: "progress" };

type Tesseract = Awaited<ReturnType<typeof createWorker>>;

let tess: Promise<Tesseract> | null = null;

const toAbsolute = (path: string) => new URL(path, self.location.origin).href;

const reportProgress = () => self.postMessage({ type: "progress" } satisfies ReceiptOcrWorkerResponse);

/** Fill the browser cache first, so a slow connection shows as progress and not as a stuck scan. */
async function download(path: string) {
  const response = await fetch(toAbsolute(path));
  if (!response.ok || !response.body) throw new Error(`Could not load ${path}: ${response.status}`);
  const reader = response.body.getReader();
  while (!(await reader.read()).done) reportProgress();
}

/**
 * Everything is served from our own origin: the site's Content-Security-Policy blocks
 * the CDN that tesseract.js uses by default. The Vietnamese model also reads Latin text.
 */
async function startTesseract(): Promise<Tesseract> {
  // tesseract.js appends "/vie.traineddata.gz"; the query keeps our hashed file name intact
  const langPath = `${vietnameseDataPath}?file=`;
  await Promise.all([download(corePath), download(`${langPath}/vie.traineddata.gz`)]);

  return new Promise((resolve, reject) => {
    createWorker("vie", OEM.LSTM_ONLY, {
      corePath: toAbsolute(corePath),
      workerPath: toAbsolute(workerPath),
      langPath: toAbsolute(langPath),
      logger: reportProgress,
      // createWorker never settles when the language data fails to load, so listen here too
      errorHandler: (error: unknown) => reject(new Error(String(error))),
    }).then(resolve, reject);
  });
}

self.addEventListener("message", (event: MessageEvent<ReceiptOcrWorkerRequest>) => {
  const request = event.data;

  void (async () => {
    try {
      tess ??= startTesseract();
      const worker = await tess;
      const {
        data: { text },
      } = await worker.recognize(new Blob([request.buffer], { type: request.mime }));
      self.postMessage({
        id: request.id,
        type: "text",
        // Keep the line breaks: the receipt parser reads line by line
        text: text.replace(/[^\S\n]+/g, " ").trim(),
      } satisfies ReceiptOcrWorkerResponse);
    } catch (error) {
      const message = error instanceof Error ? error.message : "OCR failed";
      self.postMessage({ id: request.id, type: "error", message } satisfies ReceiptOcrWorkerResponse);
    }
  })();
});
