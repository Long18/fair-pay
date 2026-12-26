// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeWorker extends EventTarget {
  static all: FakeWorker[] = [];
  terminate = vi.fn();
  postMessage = vi.fn();
  constructor() {
    super();
    FakeWorker.all.push(this);
  }
  reply(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

const photo = { type: "image/png", arrayBuffer: async () => new ArrayBuffer(1) } as File;
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("recognizeReceiptText", () => {
  let recognizeReceiptText: (file: File) => Promise<string>;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    FakeWorker.all = [];
    vi.stubGlobal("Worker", FakeWorker);
    ({ recognizeReceiptText } = await import("../receipt-ocr-client"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("replaces a stuck worker and succeeds on the second try", async () => {
    const result = recognizeReceiptText(photo);
    await wait(15_000);
    expect(FakeWorker.all[0].terminate).toHaveBeenCalled();

    FakeWorker.all[1].reply({ id: 2, type: "text", text: "TOTAL 10" });
    await expect(result).resolves.toBe("TOTAL 10");
  });

  it("throws after two stuck tries, and the next scan starts clean", async () => {
    const result = recognizeReceiptText(photo);
    const failure = expect(result).rejects.toThrow("OCR_STALLED");
    await wait(30_000);
    await failure;

    const next = recognizeReceiptText(photo);
    await wait(0);
    FakeWorker.all[2].reply({ id: 3, type: "text", text: "ok" });
    await expect(next).resolves.toBe("ok");
  });

  it("keeps waiting while the worker still makes progress", async () => {
    const result = recognizeReceiptText(photo);
    for (let i = 0; i < 6; i += 1) {
      await wait(10_000);
      FakeWorker.all[0].reply({ type: "progress" });
    }
    FakeWorker.all[0].reply({ id: 1, type: "text", text: "slow" });
    await expect(result).resolves.toBe("slow");
    expect(FakeWorker.all).toHaveLength(1);
  });
});
