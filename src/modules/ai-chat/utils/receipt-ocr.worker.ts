import { createWorker, OEM } from "tesseract.js";
import corePath from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import vietnameseDataPath from "@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz?url";

type ReceiptOcrWorkerRequest =
  | { id: number; type: "recognize"; buffer: ArrayBuffer; mime: string }
  | { id: number; type: "dispose" };

type ReceiptOcrWorkerResponse =
  | { id: number; type: "text"; text: string }
  | { id: number; type: "error"; message: string }
  | { id: number; type: "ready" };

let tess: Awaited<ReturnType<typeof createWorker>> | null = null;

const toAbsolute = (path: string) => new URL(path, self.location.origin).href;

/**
 * Everything is served from our own origin: the site's Content-Security-Policy blocks
 * the CDN that tesseract.js uses by default. The Vietnamese model also reads Latin text.
 */
async function ensureTesseract() {
  if (!tess) {
    tess = await createWorker("vie", OEM.LSTM_ONLY, {
      corePath: toAbsolute(corePath),
      workerPath: toAbsolute(workerPath),
      // tesseract.js appends "/vie.traineddata.gz"; the query keeps our hashed file name intact
      langPath: `${toAbsolute(vietnameseDataPath)}?file=`,
    });
  }
  return tess;
}

self.addEventListener("message", (event: MessageEvent<ReceiptOcrWorkerRequest>) => {
  const request = event.data;

  void (async () => {
    try {
      if (request.type === "dispose") {
        if (tess) {
          await tess.terminate();
          tess = null;
        }
        return;
      }

      if (request.type === "recognize") {
        const worker = await ensureTesseract();
        const blob = new Blob([request.buffer], { type: request.mime || "image/jpeg" });
        const {
          data: { text },
        } = await worker.recognize(blob);
        const response: ReceiptOcrWorkerResponse = {
          id: request.id,
          type: "text",
          // Keep the line breaks: the receipt parser reads line by line
          text: text.replace(/[^\S\n]+/g, " ").trim(),
        };
        self.postMessage(response);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "OCR failed";
      self.postMessage({ id: request.id, type: "error", message } satisfies ReceiptOcrWorkerResponse);
    }
  })();
});
