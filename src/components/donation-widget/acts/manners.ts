/** When the balloon may perform, and when it should leave people alone. */
const DAY = 24 * 60 * 60 * 1000;
const SNOOZE_KEY = "fairpay:balloon:rest-until";
const VISIT_KEY = "fairpay:balloon:visit";

/** Quiet time without touching the page before an outing. */
export const IDLE_MS = 6_000;
export const OUTINGS_PER_VISIT = 6;
/** Places it goes to in one outing, with an act at each. */
export const STOPS = 3;
export const GAP_MS = 30_000;
/** After someone has looked at the support panel. */
export const QUIET_AFTER_OPEN = DAY;
/** After someone has flicked the balloon away. */
export const QUIET_AFTER_FLICK = 30 * DAY;

/** Pages where money is being paid or typed in, or where the person is signing in. */
const BUSY_PAGE = /^\/(admin|debts|expenses|payments|login|register|forgot-password|update-password|profile\/edit)(\/|$)|\/(create|edit)(\/|$)|^\/settings\/./;
export const mayPerformOn = (pathname: string) => !BUSY_PAGE.test(pathname);

export function keepQuiet(ms: number) {
  try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + ms)); } catch { /* asks again next time */ }
}

interface Visit { acts: number; last: number }
function visit(): Visit {
  try {
    const stored = JSON.parse(sessionStorage.getItem(VISIT_KEY) ?? "null") as Partial<Visit> | null;
    return { acts: Number(stored?.acts) || 0, last: Number(stored?.last) || 0 };
  } catch { return { acts: 0, last: 0 }; }
}

export function countOuting() {
  try { sessionStorage.setItem(VISIT_KEY, JSON.stringify({ acts: visit().acts + 1, last: Date.now() })); } catch { /* not counted */ }
}

/** Milliseconds until the next act is allowed; Infinity when there is none left in this visit. */
export function waitBeforeNext(now = Date.now()): number {
  try { if (Number(localStorage.getItem(SNOOZE_KEY)) > now) return Infinity; } catch { /* no memory of it */ }
  const { acts, last } = visit();
  if (acts >= OUTINGS_PER_VISIT) return Infinity;
  return Math.max(0, last + GAP_MS - now);
}
