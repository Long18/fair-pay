import { describe, expect, it } from "vitest";
import { summarizeLedger } from "@/modules/personal-ledger/summary";
import type { PersonalEntry, SharedShare } from "@/modules/personal-ledger/types";

const entry = (kind: PersonalEntry["kind"], amount: number, currency = "VND"): PersonalEntry => ({
  id: `${kind}-${amount}`, kind, amount, currency, category: "Other", note: null, entry_date: "2026-12-01",
});
const share = (amount: number): SharedShare => ({
  id: `s-${amount}`, description: "Lunch", category: null, amount, currency: "VND", entry_date: "2026-12-02",
});

describe("summarizeLedger", () => {
  it("counts the user's share of shared expenses as spending", () => {
    expect(summarizeLedger([entry("income", 1000), entry("expense", 300)], [share(200)])).toEqual([
      { currency: "VND", income: 1000, spent: 500, shared: 200, left: 500 },
    ]);
  });

  it("never adds different currencies together", () => {
    const result = summarizeLedger([entry("income", 10, "USD"), entry("expense", 300)], []);
    expect(result.map((s) => [s.currency, s.left])).toEqual([["VND", -300], ["USD", 10]]);
  });
});
