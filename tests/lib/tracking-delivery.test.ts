import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TrackingDelivery } from "@/lib/journey-tracking/delivery";
import type { TrackEventInput, TrackingRequestPayload } from "@/lib/journey-tracking/types";

const session = { id: "s1" } as TrackingRequestPayload["session"];

function event(event_name: TrackEventInput["event_name"], target_key?: string): TrackEventInput {
  return { event_name, event_category: "test", page_path: "/", target_key };
}

function sentEvents(call: unknown[]): TrackEventInput[] {
  return JSON.parse((call[1] as RequestInit).body as string).events;
}

describe("TrackingDelivery", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let beacon: ReturnType<typeof vi.fn>;
  let visibility: DocumentVisibilityState;
  let delivery: TrackingDelivery;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    beacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    delivery = new TrackingDelivery({ delayMs: 1000, buildPayload: (events) => ({ session, events }) });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends without anything that would trigger a CORS preflight", async () => {
    delivery.enqueue(event("nav_click"));
    await vi.advanceTimersByTimeAsync(1000);

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.headers).toBeUndefined();
    expect(typeof init.body).toBe("string");
    expect(init.keepalive).toBe(true);
  });

  it("retries with the same event ids when the reply is lost", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("network"));
    delivery.enqueue(event("nav_click"));
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(4000);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [first] = sentEvents(fetchMock.mock.calls[0]);
    const [second] = sentEvents(fetchMock.mock.calls[1]);
    expect(first.event_id).toBeTruthy();
    expect(second.event_id).toBe(first.event_id);
  });

  it("does not retry a request the server refuses", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400 });
    delivery.enqueue(event("nav_click"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("waits a minute when told it sends too much, then delivers everything", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 429 });
    delivery.enqueue(event("nav_click", "0"));
    await vi.advanceTimersByTimeAsync(1000);
    // New events during the wait must not knock on the door again
    for (let i = 1; i < 45; i += 1) delivery.enqueue(event("nav_click", String(i)));
    await vi.advanceTimersByTimeAsync(58_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Refused more often than a broken connection may fail
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    fetchMock.mockClear();
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    await vi.advanceTimersByTimeAsync(61_000);
    const keys = fetchMock.mock.calls.flatMap(sentEvents).map((sent) => sent.target_key);
    expect(keys).toEqual(Array.from({ length: 45 }, (_, i) => String(i)));
  });

  it("stops after four failed attempts", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockRejectedValue(new TypeError("network"));
    delivery.enqueue(event("nav_click"));
    await vi.advanceTimersByTimeAsync(600_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("sends events queued while a request is in flight", async () => {
    let finish: (value: unknown) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    delivery.enqueue(event("nav_click", "a"));
    await vi.advanceTimersByTimeAsync(1000);
    delivery.enqueue(event("nav_click", "b"));
    await vi.advanceTimersByTimeAsync(1000);
    finish({ ok: true, status: 200 });
    await vi.advanceTimersByTimeAsync(10);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentEvents(fetchMock.mock.calls[1])[0].target_key).toBe("b");
  });

  it("hands events to the browser at once when the page is in the background", () => {
    visibility = "hidden";
    delivery.enqueue(event("page_engaged"));
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(typeof beacon.mock.calls[0][1]).toBe("string");
  });

  it("counts a view once when the page mounts twice, but keeps every click", () => {
    delivery.enqueue(event("debt_detail_opened"));
    delivery.enqueue(event("debt_detail_opened"));
    delivery.enqueue(event("nav_click"));
    delivery.enqueue(event("nav_click"));
    delivery.flushOnLeave();
    const names = JSON.parse(beacon.mock.calls[0][1]).events.map((e: TrackEventInput) => e.event_name);
    expect(names).toEqual(["debt_detail_opened", "nav_click", "nav_click"]);
  });
});
