/** The daily table: three made-up bills split among friends. Same day, same puzzle for everyone. */

/** One coin on the table, in đồng. */
export const COIN = 50000;
const NAMES = ["An", "Bình", "Chi", "Dũng", "Hà", "Khoa", "Lan", "Minh", "Ngọc", "Phúc"];
/** Keys under guest.table.items. The first bill follows the time of day, like the food on the table. */
const MEALS = ["coffee", "lunch", "bubbleTea", "hotpot"] as const;
const EXTRAS = ["ride", "movie", "karaoke", "iceCream", "ricePaper", "gift", "badminton", "fruit"] as const;

export type Bill = { item: (typeof MEALS)[number] | (typeof EXTRAS)[number]; total: number; payer: string; size: number };
export type Puzzle = { people: string[]; nets: number[]; bills: Bill[]; best: number };
export type Move = { from: number; to: number; amount: number };

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fewest transfers that settle everyone: people minus the most groups that already sum to zero. */
export function fewestMoves(nets: number[]): number {
  const open = nets.filter(Boolean);
  const full = (1 << open.length) - 1;
  const sum = new Array<number>(full + 1).fill(0);
  const groups = new Array<number>(full + 1).fill(0);
  for (let mask = 1; mask <= full; mask++) {
    const low = Math.log2(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)] + open[low];
    for (let i = 0; i < open.length; i++) {
      if (mask & (1 << i)) groups[mask] = Math.max(groups[mask], groups[mask ^ (1 << i)]);
    }
    if (sum[mask] === 0) groups[mask]++;
  }
  return open.length - groups[full];
}

/** One best line of play: always the full min(debt, credit), as the game does. */
export function solve(nets: number[]): Move[] {
  const target = fewestMoves(nets);
  if (!target) return [];
  for (let from = 0; from < nets.length; from++) {
    for (let to = 0; to < nets.length; to++) {
      if (nets[from] <= 0 || nets[to] >= 0) continue;
      const next = nets.slice();
      const amount = Math.min(next[from], -next[to]);
      next[from] -= amount;
      next[to] += amount;
      if (fewestMoves(next) === target - 1) return [{ from, to, amount }, ...solve(next)];
    }
  }
  return [];
}

/** nets: coins a person still has to hand over (+) or is waiting for (-). */
export function dailyPuzzle(day: number, meal: number): Puzzle {
  const rand = random(day * 7919 + 17);
  const pick = (n: number) => Math.floor(rand() * n);
  const shuffle = <T,>(list: readonly T[]): T[] => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  for (;;) {
    const people = shuffle(NAMES).slice(0, day % 3 === 0 ? 4 : 5);
    const nets = people.map(() => 0);
    const extras = shuffle(EXTRAS);
    const bills = [0, 1, 2].map((k) => {
      const size = k === 0 ? people.length : 2 + pick(people.length - 1);
      const share = 1 + pick(k === 0 ? 3 : 4);
      const group = shuffle(people.map((_, i) => i)).slice(0, size);
      const payer = group[pick(size)];
      for (const i of group) nets[i] += share;
      nets[payer] -= share * size;
      return { item: k === 0 ? MEALS[meal] : extras[k], total: share * size * COIN, payer: people[payer], size };
    });
    const open = nets.filter(Boolean).length;
    const heaviest = Math.max(...nets.map(Math.abs));
    if (open < 4 || heaviest > 6) continue;
    const best = fewestMoves(nets);
    // A hidden pair or trio has to exist, otherwise any order of play is already the shortest one.
    if (people.length === 5 && (open < 5 || best !== open - 2)) continue;
    if (people.length === 4 && best > 3) continue;
    // The table must start visibly crooked.
    return { people, nets, bills, best };
  }
}
