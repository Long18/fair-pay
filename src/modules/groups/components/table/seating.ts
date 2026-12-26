import type { DirectDebt } from "@/modules/payments/hooks/use-balance-calculation";
import type { SeatLook } from "@/modules/home-table/table-scene";

export const MAX_SEATS = 8;
/** Tallest pile one person's debts make, before rounding. Higher and the coins hide the people. */
const TALLEST = 8;

type Person = { user_id: string; user_name: string; avatar_url?: string | null; balance: number };
export type Guest = Person & { short: string };

// Seat 0 is always the viewer. Nobody sits dead centre in front, where they would hide the food.
const ANGLES: Record<number, number[]> = {
  2: [232, 52],
  3: [232, 90, 308],
  4: [232, 308, 38, 142],
  5: [232, 308, 16, 90, 164],
  6: [232, 308, 4, 62, 118, 176],
  7: [232, 308, 2, 46, 90, 134, 178],
  8: [230, 310, 354, 32, 70, 110, 148, 186],
};
const TINTS = ["#f3b340", "#8f7ac2", "#ee7259", "#2f9c90", "#3f74b8", "#d9687f", "#7fa650", "#5b8fa8"];
const HAIR = [3, 4, 2, 0, 1, 4, 2, 0];

export const groupLooks = (count: number): SeatLook[] =>
  ANGLES[count].map((angle, i) => ({
    angle,
    stackSide: count > 5 ? 20 : angle > 90 && angle < 270 ? -26 : 26,
    tint: TINTS[i],
    hair: HAIR[i],
  }));

/** The viewer first, then the people they have debts with, then whoever is furthest from even. */
export function seatGuests(people: Person[], debts: DirectDebt[], me: string): Guest[] {
  const withMe = new Map<string, number>();
  for (const { from, to, amount } of debts) {
    if (from === me) withMe.set(to, amount);
    if (to === me) withMe.set(from, amount);
  }
  const rank = (p: Person) => (p.user_id === me ? Infinity : withMe.has(p.user_id) ? 1e15 + withMe.get(p.user_id)! : Math.abs(p.balance));
  const seated = [...people].sort((a, b) => rank(b) - rank(a)).slice(0, MAX_SEATS);
  const first = (p: Person) => p.user_name.trim().split(/\s+/)[0] || p.user_name;
  return seated.map((p) => ({
    ...p,
    short: seated.filter((other) => first(other) === first(p)).length > 1 ? p.user_name : first(p),
  }));
}

export interface CoinPlan {
  /** Money one coin stands for: a round sum, whether the group shares coffee or a trip. */
  unit: number;
  /** Coins everyone has once all is paid. */
  even: number;
}

export const coinsFor = (amount: number, unit: number) => Math.max(1, Math.round(amount / unit));

export function planCoins(debts: DirectDebt[], guests: Guest[]): CoinPlan {
  const seated = new Set(guests.map((g) => g.user_id));
  const onTable = debts.filter((d) => seated.has(d.from) && seated.has(d.to));
  const sum = (id: string, side: "from" | "to") => onTable.reduce((a, d) => (d[side] === id ? a + d.amount : a), 0);
  const top = Math.max(1, ...guests.map((g) => Math.max(sum(g.user_id, "from"), sum(g.user_id, "to"))));
  const digit = 10 ** Math.floor(Math.log10(top / TALLEST));
  const unit = [1, 2, 5, 10].map((k) => k * digit).find((k) => top / k <= TALLEST + 1e-9) ?? top / TALLEST;
  const incoming = guests.map((g) => onTable.reduce((a, d) => (d.to === g.user_id ? a + coinsFor(d.amount, unit) : a), 0));
  return { unit, even: Math.max(0, ...incoming) + 1 };
}

/** Coins above (+) or below (-) the even pile, seat by seat. Always adds up to zero. */
export function coinNets(debts: DirectDebt[], guests: Guest[], unit: number): number[] {
  const seat = new Map(guests.map((g, i) => [g.user_id, i]));
  const nets = guests.map(() => 0);
  for (const debt of debts) {
    const from = seat.get(debt.from);
    const to = seat.get(debt.to);
    if (from === undefined || to === undefined) continue;
    const coins = coinsFor(debt.amount, unit);
    nets[from] += coins;
    nets[to] -= coins;
  }
  return nets;
}

/**
 * The one payment that turns `before` into `after`, as coins between two seats.
 * Null when nothing moved or when more than one pair changed.
 */
export function coinMove(before: number[], after: number[]): { from: number; to: number; amount: number } | null {
  const changed = before.flatMap((n, i) => (n === after[i] ? [] : [i]));
  if (changed.length !== 2) return null;
  const [a, b] = changed;
  const [from, to] = after[a] < before[a] ? [a, b] : [b, a];
  return { from, to, amount: before[from] - after[from] };
}
