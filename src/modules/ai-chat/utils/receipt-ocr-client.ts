import type { ReceiptOcrWorkerRequest, ReceiptOcrWorkerResponse } from "./receipt-ocr.worker";

/** The worker reports progress while it downloads and reads. Silence this long means it is stuck. */
const STALL_MS = 15_000;
const MAX_ATTEMPTS = 2;

type OcrPending = {
  resolve: (text: string) => void;
  reject: (error: Error) => void;
  restartTimer: () => void;
};

let worker: Worker | null = null;
let requestId = 0;
const pending = new Map<number, OcrPending>();

/** Drop the worker, and with it anything stuck inside, so the next scan starts clean. */
function resetWorker(error: Error): void {
  worker?.terminate();
  worker = null;
  const waiting = [...pending.values()];
  pending.clear();
  waiting.forEach(({ reject }) => reject(error));
}

function ensureReceiptOcrWorker(): Worker {
  if (worker) return worker;

  const created = new Worker(new URL("./receipt-ocr.worker.ts", import.meta.url), { type: "module" });
  worker = created;

  created.addEventListener("message", (event: MessageEvent<ReceiptOcrWorkerResponse>) => {
    const message = event.data;
    if (message.type === "progress") {
      pending.forEach(({ restartTimer }) => restartTimer());
      return;
    }
    if (message.type === "error") {
      resetWorker(new Error(message.message));
      return;
    }
    const slot = pending.get(message.id);
    pending.delete(message.id);
    slot?.resolve(message.text);
  });

  created.addEventListener("error", () => {
    if (worker === created) resetWorker(new Error("Receipt OCR worker failed"));
  });

  return created;
}

async function postRecognize(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const id = ++requestId;
  const activeWorker = ensureReceiptOcrWorker();
  let timer: number | undefined;

  try {
    return await new Promise<string>((resolve, reject) => {
      const restartTimer = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => resetWorker(new Error("OCR_STALLED")), STALL_MS);
      };
      pending.set(id, { resolve, reject, restartTimer });
      restartTimer();
      activeWorker.postMessage({
        id,
        type: "recognize",
        buffer,
        mime: file.type || "image/jpeg",
      } satisfies ReceiptOcrWorkerRequest);
    });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Run receipt OCR in a dedicated worker (keeps the main thread responsive).
 * Retries once with a fresh worker, then throws. Never waits forever.
 */
export async function recognizeReceiptText(file: File): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await postRecognize(file);
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS) throw error;
    }
  }
}
