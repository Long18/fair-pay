import { captureVisitContext } from "./visit-context";
import type { TrackEventInput, TrackingRequestPayload } from "./types";

/** Keeps one request well under the 64 KB browsers allow while a page closes. */
const BATCH_SIZE = 20;
const MAX_QUEUE_SIZE = 100;
const MAX_ATTEMPTS = 4;
/** The server counts events per minute. After "too many" the queue waits this long. */
const PAUSE_MS = 60_000;
/** The same view reported twice this close together is one view (a page can mount twice on back). */
const DUPLICATE_WINDOW_MS = 1000;
const VIEW_EVENT = /_(view|viewed|opened)$/;

interface TrackingDeliveryOptions {
  delayMs: number;
  /** Wraps a batch with the current session. Null while there is no session. */
  buildPayload: (events: TrackEventInput[]) => TrackingRequestPayload | null;
  /** Runs before a normal send, e.g. to refresh an expired sign-in. */
  prepare?: () => Promise<void>;
}

function endpoint(): string | null {
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "");
  return base ? `${base}/functions/v1/track-client-event` : null;
}

function duplicateKey(event: TrackEventInput): string {
  return [event.event_name, event.page_path, event.target_key, event.flow_name, event.step_name].join("|");
}

/**
 * Queue shared by the full journey and the pseudonymous tier.
 *
 * Bodies go out as plain text with the sign-in inside, so the browser sends no
 * CORS preflight. A preflighted request is dropped when the page is closing,
 * which used to lose the last events of every visit. Every event carries its own
 * id and the server ignores an id it already has, so a retry never counts twice.
 */
export class TrackingDelivery {
  private context?: ReturnType<typeof captureVisitContext>;
  private queue: TrackEventInput[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private isSending = false;
  private failedAttempts = 0;
  private pausedUntil = 0;
  private lastSeen = new Map<string, number>();

  constructor(private readonly options: TrackingDeliveryOptions) {}

  enqueue(event: TrackEventInput): void {
    if (this.isRepeatedView(event)) return;

    if (event.event_name === "session_started") this.context = captureVisitContext();
    this.queue.push({ ...event, event_id: crypto.randomUUID() });
    this.trim();

    if (document.visibilityState === "hidden") {
      this.flushOnLeave();
    } else if (this.queue.length >= BATCH_SIZE) {
      void this.flush();
    } else {
      this.schedule(this.options.delayMs);
    }
  }

  private payload(events: TrackEventInput[]) {
    const payload = this.options.buildPayload(events);
    if (!payload || !events.some((event) => event.event_name === "session_started")) return payload;
    return { ...payload, session: { ...payload.session, ...this.context } };
  }

  async flush(): Promise<void> {
    if (this.isSending || this.queue.length === 0) return;
    if (Date.now() < this.pausedUntil) {
      this.schedule(this.pausedUntil - Date.now());
      return;
    }
    this.isSending = true;
    this.cancelTimer();

    let batch: TrackEventInput[] = [];
    let delivered: boolean;
    try {
      await this.options.prepare?.();
      batch = this.queue.splice(0, BATCH_SIZE);
      const payload = batch.length > 0 ? this.payload(batch) : null;
      delivered = payload === null || (await this.send(payload));
    } catch {
      delivered = false;
    } finally {
      this.isSending = false;
    }

    if (delivered) {
      this.failedAttempts = 0;
      if (this.queue.length > 0) this.schedule(0);
      return;
    }

    if (Date.now() < this.pausedUntil) {
      // Not a failure: the events are fine, they only have to wait
      this.queue.unshift(...batch);
      this.trim();
      this.schedule(this.pausedUntil - Date.now());
      return;
    }

    this.failedAttempts += 1;
    if (this.failedAttempts >= MAX_ATTEMPTS) {
      this.failedAttempts = 0;
      console.warn("[Tracking] Gave up on events", batch.map((event) => event.event_name));
      if (this.queue.length > 0) this.schedule(this.options.delayMs);
      return;
    }
    this.queue.unshift(...batch);
    this.trim();
    this.schedule(this.options.delayMs * 4 ** this.failedAttempts);
  }

  /** The page is closing or in the background: hand everything to the browser now. */
  flushOnLeave(): void {
    this.cancelTimer();
    while (this.queue.length > 0) {
      const payload = this.payload(this.queue.splice(0, BATCH_SIZE));
      if (!payload) return;
      const body = JSON.stringify(payload);
      const url = endpoint();
      if (!url || navigator.sendBeacon?.(url, body)) continue;
      void this.post(url, body).catch(() => {});
    }
  }

  private isRepeatedView(event: TrackEventInput): boolean {
    if (!VIEW_EVENT.test(event.event_name)) return false;
    const now = Date.now();
    const key = duplicateKey(event);
    const previous = this.lastSeen.get(key);
    if (this.lastSeen.size > 200) this.lastSeen.clear();
    this.lastSeen.set(key, now);
    return previous !== undefined && now - previous < DUPLICATE_WINDOW_MS;
  }

  clear(): void {
    this.cancelTimer();
    this.queue = [];
    this.failedAttempts = 0;
    this.lastSeen.clear();
  }

  /** True when there is nothing to gain from sending the batch again. */
  private async send(payload: TrackingRequestPayload): Promise<boolean> {
    const url = endpoint();
    if (!url) return true;
    const response = await this.post(url, JSON.stringify(payload));
    if (response.ok) return true;
    if (response.status === 429) this.pausedUntil = Date.now() + PAUSE_MS;
    return response.status < 500 && response.status !== 429;
  }

  private post(url: string, body: string): Promise<Response> {
    return fetch(url, { method: "POST", body, keepalive: true });
  }

  private schedule(delayMs: number): void {
    this.cancelTimer();
    this.timer = setTimeout(() => void this.flush(), delayMs);
  }

  private cancelTimer(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
  }

  private trim(): void {
    if (this.queue.length > MAX_QUEUE_SIZE) this.queue = this.queue.slice(-MAX_QUEUE_SIZE);
  }
}
