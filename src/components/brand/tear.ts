/**
 * The one shape FairPay owns: a sheet torn between the people who share it.
 * The same two people always get the same edge, so the two halves only fit each other.
 * Shared rules with api/_lib/og-sheet.ts (link pictures) and claims/slip/paper.ts (payment slip).
 */
export function randomFrom(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Order does not matter: "you and Linh" is the same tear as "Linh and you". */
export const pairSeed = (a = "", b = "") => [a, b].sort().join("-");

/** Sideways offsets of a torn edge, one every `step`, each between about -amp and amp. */
export function tearOffsets(seed: string, length: number, step: number, amp: number) {
  const random = randomFrom(seed);
  const out: number[] = [];
  let drift = 0;
  for (let y = 0; y <= length + step; y += step) {
    drift = drift * 0.45 + (random() - 0.5) * 2 * amp * 0.8;
    out.push(drift);
  }
  return out;
}

export type Ink = "teal" | "orange" | "blue" | "violet" | "rose" | "amber";
/** Light from above, as on the app icon: the top of each ink. */
export const LIT: Record<Ink, string> = { teal: "#12A08F", orange: "#F0683A", blue: "#4A82DE", violet: "#9A62D8", rose: "#DB5A8A", amber: "#C98A17" };
/** Paper, then the line colour printed on it. Same inks as the link pictures. */
export const INKS: Record<Ink, [paper: string, line: string]> = {
  teal: ["#00716F", "#8FF0D8"], orange: ["#B8430F", "#FFC27A"], blue: ["#1F4FA3", "#8CC4FF"],
  violet: ["#6A2FA0", "#E3A6FF"], rose: ["#A52A57", "#FFB3CC"], amber: ["#865600", "#FFD979"],
};
const ORDER = Object.keys(INKS) as Ink[];
export const inkFor = (seed: string): Ink => ORDER[Math.floor(randomFrom(`${seed}ink`)() * ORDER.length)];

const TAU = Math.PI * 2;
type Point = [number, number];
const path = (points: Point[], close = false) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}${close ? "Z" : ""}`;

/** One petal curve turned a little at a time: nobody else gets the same flower. */
export function rosette(random: () => number, cx: number, cy: number, radius: number, turns: number, detail = 16) {
  const petals = 6 + Math.floor(random() * 6), depth = 0.15 + random() * 0.12, steps = petals * detail;
  let d = "";
  for (let i = 0; i < turns; i++) for (const side of [1, -1]) {
    const size = radius * (1 - (0.62 * i) / turns), phase = ((side * (i + 0.5)) / turns) * Math.PI * 0.9;
    d += path(Array.from({ length: steps }, (_, s): Point => {
      const a = (s / steps) * TAU, r = size * (1 - depth + depth * Math.cos(petals * a + phase));
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }), true);
  }
  return d;
}

export function ribbon(random: () => number, width: number, y: number, amp: number, count: number) {
  const slow = 2 + Math.floor(random() * 2), fast = slow + 2 + Math.floor(random() * 3), phase = random() * TAU;
  let d = "";
  for (let i = 0; i < count; i++) {
    const points: Point[] = [];
    for (let x = -8; x <= width + 8; x += 8) {
      const u = (x / width) * TAU;
      points.push([x, y + amp * (0.55 + 0.45 * Math.cos((u * slow) / 2 + phase)) * Math.sin(u * fast * 0.7 + (i / count) * TAU) + amp * 0.35 * Math.sin(u * slow + phase)]);
    }
    d += path(points);
  }
  return d;
}
