import type { Act } from "./acts";

const SEEN_KEY = "fairpay:balloon:seen";
/** A replay waits until at least this many other acts have been on. */
const REST_BETWEEN_REPEATS = 20;

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** A random act, never of the same kind as the last one and never one of the recent ones. */
export function draw(acts: Act[], seen: string[]): { act: Act; seen: string[] } {
  let past = seen.filter((id) => acts.some((act) => act.id === id));
  const lastKind = acts.find((act) => act.id === past.at(-1))?.kind;
  const open = () => acts.filter((act) => act.kind !== lastKind && !past.includes(act.id));
  let left = open();
  if (!left.length) {
    past = past.slice(-REST_BETWEEN_REPEATS);
    left = open();
  }
  // Larger kinds come up a little more, so no kind is left over at the end
  const size = (kind: string) => left.filter((act) => act.kind === kind).length;
  const kinds = [...new Set(left.map((act) => act.kind))];
  const most = Math.max(...kinds.map(size));
  const kind = pick(kinds.filter((k) => size(k) >= most - 1));
  const act = pick(left.filter((a) => a.kind === kind));
  return { act, seen: [...past.filter((id) => id !== act.id), act.id] };
}

/** Same, remembering on this device what has been on. */
export function nextAct(acts: Act[]): Act {
  let seen: string[] = [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    if (Array.isArray(stored)) seen = stored.filter((id): id is string => typeof id === "string");
  } catch { /* private mode or damaged value: start over */ }
  const next = draw(acts, seen);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(next.seen)); } catch { /* nothing to remember with */ }
  return next.act;
}
