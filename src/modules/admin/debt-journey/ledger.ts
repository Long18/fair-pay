/** Rebuilds what somebody owed at a past moment from today's rows and their older versions. */

export interface LedgerExpense {
  title: string;
  total: number;
  currency: string;
  category: string | null;
  date: string;
  payer_id: string;
}

export interface LedgerSplit {
  expense_id: string;
  /** Profile id, or the email of somebody who has not joined yet. */
  person: string;
  share: number;
  paid: number | null;
  paid_at: string | null;
}

/** [record id, valid until (null = still so today), the row (null = it did not exist yet)] */
export type LedgerVersion<T> = [id: string, until: string | null, row: T | null];

export interface Debt {
  splitId: string;
  expenseId: string;
  expense: LedgerExpense;
  counterparty: string;
  direction: "i_owe" | "they_owe";
  share: number;
  paid: number;
  remaining: number;
  paidAt: string | null;
  status: "paid" | "unpaid" | "partial";
}

export interface Balance {
  counterparty: string;
  currency: string;
  /** Negative when the person owes. */
  net: number;
  openCount: number;
}

interface Change {
  at: number;
  expenseId: string | null;
  /** Everybody whose numbers this change touched. */
  people: string[];
  settlement: { debtor: string } | null;
}

type Timeline<T> = Map<string, { until: number; row: T | null }[]>;

const TOLERANCE = 0.01;
const vietnamDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

function toTimeline<T>(versions: LedgerVersion<T>[]): Timeline<T> {
  const timeline: Timeline<T> = new Map();
  for (const [id, until, row] of versions) {
    const entry = { until: until === null ? Infinity : Date.parse(until), row };
    const list = timeline.get(id);
    if (list) list.push(entry);
    else timeline.set(id, [entry]);
  }
  for (const list of timeline.values()) list.sort((a, b) => a.until - b.until);
  return timeline;
}

function rowAt<T>(list: { until: number; row: T | null }[] | undefined, at: number): T | null {
  return list?.find((version) => version.until > at)?.row ?? null;
}

export class Ledger {
  private readonly expenses: Timeline<LedgerExpense>;
  private readonly splits: Timeline<LedgerSplit>;
  private readonly changes: Change[];
  private readonly knownSince: number;

  constructor(
    expenses: LedgerVersion<LedgerExpense>[],
    splits: LedgerVersion<LedgerSplit>[],
    knownSince: string | null,
  ) {
    this.expenses = toTimeline(expenses);
    this.splits = toTimeline(splits);
    this.knownSince = knownSince ? Date.parse(knownSince) : Infinity;
    this.changes = this.collectChanges();
  }

  private collectChanges(): Change[] {
    const changes: Change[] = [];
    for (const list of this.splits.values()) {
      list.forEach(({ until, row }, index) => {
        if (until === Infinity) return;
        const after = list[index + 1]?.row ?? null;
        const expenseId = (after ?? row)?.expense_id ?? null;
        const expense = expenseId ? rowAt(this.expenses.get(expenseId), until - 1) ?? rowAt(this.expenses.get(expenseId), until) : null;
        const onlyPaid = !!row && !!after && row.person === after.person && Number(row.share) === Number(after.share);
        changes.push({
          at: until,
          expenseId,
          people: [row?.person, after?.person, expense?.payer_id].filter((id): id is string => !!id),
          settlement: onlyPaid ? { debtor: row.person } : null,
        });
      });
    }
    for (const [id, list] of this.expenses) {
      for (const { until, row } of list) {
        if (until === Infinity) continue;
        const people = [...this.splits.values()].flatMap((versions) =>
          versions.filter((version) => version.row?.expense_id === id).map((version) => version.row!.person),
        );
        changes.push({ at: until, expenseId: id, people: row ? [...people, row.payer_id] : people, settlement: null });
      }
    }
    return changes.sort((a, b) => a.at - b.at);
  }

  expenseAt(id: string, at: number): LedgerExpense | null {
    return rowAt(this.expenses.get(id), at);
  }

  /** Everybody's share of one expense. */
  splitsAt(expenseId: string, at: number): (LedgerSplit & { id: string })[] {
    const found: (LedgerSplit & { id: string })[] = [];
    for (const [id, list] of this.splits) {
      const row = rowAt(list, at);
      if (row?.expense_id === expenseId) found.push({ ...row, id });
    }
    return found;
  }

  /** The rows a person's debt screens were built from, newest first. Same rules as the app. */
  debtsAt(person: string, at: number): Debt[] {
    const today = vietnamDay.format(at);
    const debts: Debt[] = [];
    for (const [splitId, list] of this.splits) {
      const split = rowAt(list, at);
      if (!split) continue;
      const expense = this.expenseAt(split.expense_id, at);
      if (!expense || expense.date > today || split.person === expense.payer_id) continue;
      if (split.person !== person && expense.payer_id !== person) continue;
      const share = Number(split.share);
      const paid = Number(split.paid);
      const remaining = Math.max(0, share - paid);
      const isPaid = remaining <= TOLERANCE;
      debts.push({
        splitId,
        expenseId: split.expense_id,
        expense,
        counterparty: split.person === person ? expense.payer_id : split.person,
        direction: split.person === person ? "i_owe" : "they_owe",
        share: isPaid ? share : remaining,
        paid,
        remaining: isPaid ? 0 : remaining,
        paidAt: split.paid_at,
        status: isPaid ? "paid" : paid > 0 ? "partial" : "unpaid",
      });
    }
    return debts.sort((a, b) => b.expense.date.localeCompare(a.expense.date) || a.splitId.localeCompare(b.splitId));
  }

  /** The instant somebody's payment (or its undo) was stored, near the moment their phone said so. */
  paymentNear(person: string, at: number, windowMs: number, taken: number[] = []): number | null {
    let best: number | null = null;
    for (const change of this.changes) {
      if (change.settlement?.debtor !== person || Math.abs(change.at - at) > windowMs || taken.includes(change.at)) continue;
      if (best === null || Math.abs(change.at - at) < Math.abs(best - at)) best = change.at;
    }
    return best;
  }

  /**
   * Whether these numbers can only be an estimate. The visit is timed by the person's phone and the
   * changes by the server, so when the two are close nobody can tell which came first. `ordered` lists
   * the changes whose place in the visit is known.
   */
  isUncertain(at: number, windowMs: number, about: { person: string } | { expenseId: string }, ordered: number[]): boolean {
    if (at < this.knownSince) return true;
    return this.changes.some((change) =>
      Math.abs(change.at - at) <= windowMs && !ordered.includes(change.at) &&
      ("person" in about ? change.people.includes(about.person) : change.expenseId === about.expenseId));
  }
}

/** One line per person on the home screen. */
export function toBalances(debts: Debt[]): Balance[] {
  const byPerson = new Map<string, Balance>();
  for (const debt of debts) {
    const key = `${debt.counterparty}|${debt.expense.currency}`;
    const balance = byPerson.get(key) ?? {
      counterparty: debt.counterparty,
      currency: debt.expense.currency,
      net: 0,
      openCount: 0,
    };
    balance.net += debt.direction === "i_owe" ? -debt.remaining : debt.remaining;
    if (debt.remaining > 0) balance.openCount += 1;
    byPerson.set(key, balance);
  }
  return [...byPerson.values()]
    .map((balance) => ({ ...balance, net: Math.round(balance.net) }))
    .filter((balance) => balance.net !== 0)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}
