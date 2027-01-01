import { useSyncExternalStore } from "react";

/** How often this device saw the character point at the pay button, and whether its owner has ever pressed it. */
const KEY = "fairpay:pay-cue";
const ENOUGH = 5;

interface Cue {
  seen: number;
  used: boolean;
}

function read(): Cue {
  try {
    return { seen: 0, used: false, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Cue>) };
  } catch {
    return { seen: 0, used: false };
  }
}

function write(next: Partial<Cue>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...next }));
  } catch {
    // Private windows: it simply points again next time
  }
}

/** The full act is for people who have not found the button yet. */
export const needsCue = () => !read().used && read().seen < ENOUGH;
export const cueSeen = () => write({ seen: read().seen + 1 });
export const cueUsed = () => write({ used: true });

/** True while the character is pointing. Everything else that moves for attention waits. */
let pointing = false;
const listeners = new Set<() => void>();
export function setPointing(next: boolean) {
  if (pointing === next) return;
  pointing = next;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const usePointing = () => useSyncExternalStore(subscribe, () => pointing, () => false);
