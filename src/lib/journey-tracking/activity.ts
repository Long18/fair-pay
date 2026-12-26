/** A visit ends after this long without activity, the same rule GA4 and Firebase use. */
export const SESSION_IDLE_MS = 30 * 60 * 1000;

/** Tells whether the next event belongs to a new visit. */
export class IdleClock {
  private lastActiveAt = Date.now();

  /** Records activity. Returns true when the previous visit had already ended. */
  touch(now = Date.now()): boolean {
    const ended = now - this.lastActiveAt >= SESSION_IDLE_MS;
    this.lastActiveAt = now;
    return ended;
  }
}

export function getDisplayMode(): "installed" | "browser" {
  return window.matchMedia?.("(display-mode: standalone)").matches ? "installed" : "browser";
}
