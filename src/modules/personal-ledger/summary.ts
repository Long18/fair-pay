import type { PersonalEntry, SharedShare } from "./types";

export interface LedgerSummary {
  currency: string;
  income: number;
  /** Personal spending plus the user's share of shared expenses */
  spent: number;
  shared: number;
  left: number;
}

/** One summary per currency: amounts in different currencies are never added together. */
export function summarizeLedger(entries: PersonalEntry[], shares: SharedShare[]): LedgerSummary[] {
  const byCurrency = new Map<string, LedgerSummary>();
  const forCurrency = (currency: string) => {
    const existing = byCurrency.get(currency);
    if (existing) return existing;
    const created = { currency, income: 0, spent: 0, shared: 0, left: 0 };
    byCurrency.set(currency, created);
    return created;
  };

  for (const entry of entries) {
    const summary = forCurrency(entry.currency);
    if (entry.kind === "income") summary.income += entry.amount;
    else summary.spent += entry.amount;
  }
  for (const share of shares) {
    const summary = forCurrency(share.currency);
    summary.spent += share.amount;
    summary.shared += share.amount;
  }

  return [...byCurrency.values()]
    .map((summary) => ({ ...summary, left: summary.income - summary.spent }))
    .sort((a, b) => Number(b.currency === "VND") - Number(a.currency === "VND"));
}
