import { useSyncExternalStore } from "react";

/** The bubbles live in different parts of the app (page, layout, app root) but share one column. */
interface RailState {
  /** Where the bubbles are drawn. */
  node: HTMLElement | null;
  /** All bubbles are fully out; otherwise they peek from the edge. */
  out: boolean;
  /** Id of the bubble whose panel is open. */
  open: string | null;
  blink: boolean;
  /** Something points at a bubble (the first-run tour): keep them all out. */
  hold: boolean;
}

let state: RailState = { node: null, out: false, open: null, blink: false, hold: false };
const listeners = new Set<() => void>();

export function setRail(next: Partial<RailState>) {
  if ((Object.keys(next) as (keyof RailState)[]).every((key) => state[key] === next[key])) return;
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useRail = () => useSyncExternalStore(subscribe, () => state, () => state);

/** Opening one panel closes the other; closing only counts for the panel that is open. */
export function setRailOpen(id: string, open: boolean) {
  if (open) setRail({ open: id });
  else if (state.open === id) setRail({ open: null });
}
