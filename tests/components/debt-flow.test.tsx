import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

import { BalanceRecentTransactionsPreview } from "@/components/dashboard/balance/balance-recent-transactions-preview";
import { formatCompactAmount, formatExpenseDay } from "@/lib/debt-row-format";
import { getReminderLink } from "@/modules/admin/pages/admin-devtool/helpers";

vi.mock("@/hooks/use-haptics", () => ({
  useHaptics: () => ({ tap: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const expense = (n: number, over = {}) => ({
  split_id: `s${n}`,
  expense_id: `e${n}`,
  description: `Expense ${n}`,
  amount: 200000,
  currency: "VND",
  expense_date: "2026-12-19",
  my_share: 50000,
  settled_amount: 0,
  direction: "i_owe" as const,
  status: "unpaid" as const,
  is_settled: false,
  ...over,
});

const Landing = () => {
  const location = useLocation();
  return <p>{`${location.pathname} from ${(location.state as { from?: string })?.from}`}</p>;
};

const renderPreview = (expenses: ReturnType<typeof expense>[]) =>
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route
          path="/"
          element={
            <BalanceRecentTransactionsPreview expenses={expenses} counterpartyName="An" onViewDetails={vi.fn()} />
          }
        />
        <Route path="/expenses/show/:id" element={<Landing />} />
      </Routes>
    </MemoryRouter>,
  );

describe("unpaid expenses behind a balance", () => {
  it("lists unpaid expenses even when newer ones are settled", () => {
    renderPreview([
      expense(1, { is_settled: true, status: "paid" }),
      expense(2, { is_settled: true, status: "paid" }),
      expense(3, { is_settled: true, status: "paid" }),
      expense(4),
      expense(5, { direction: "they_owe" }),
    ]);
    expect(screen.queryByText("Expense 1")).toBeNull();
    expect(screen.getByText("Expense 4")).toBeInTheDocument();
    expect(screen.getByText(/^-50.000 VND$/)).toBeInTheDocument();
    expect(screen.getByText(/^\+50.000 VND$/)).toBeInTheDocument();
  });

  it("shows at most five rows", () => {
    renderPreview([1, 2, 3, 4, 5, 6].map((n) => expense(n)));
    expect(screen.getByText("Expense 5")).toBeInTheDocument();
    expect(screen.queryByText("Expense 6")).toBeNull();
  });

  it("remembers the page an expense was opened from", () => {
    renderPreview([expense(1)]);
    fireEvent.click(screen.getByText("Expense 1"));
    expect(screen.getByText("/expenses/show/e1 from /")).toBeInTheDocument();
  });
});

describe("debt row formatting", () => {
  const now = new Date("2026-12-26");
  it("follows the language and adds the year only for other years", () => {
    expect(formatExpenseDay("2026-12-19", "vi", now)).toBe("19/12");
    expect(formatExpenseDay("2025-12-19", "vi", now)).toBe("19/12/2025");
    expect(formatExpenseDay("2026-12-19", "en", now)).toBe("Dec 19");
  });
  it("shortens VND only", () => {
    expect(formatCompactAmount(1100000, "VND")).toBe("1.100.000đ");
    expect(formatCompactAmount(12, "USD")).toBe("12 USD");
  });
});

describe("reminder link", () => {
  const a = "11111111-1111-4111-8111-111111111111";
  const b = "22222222-2222-4222-8222-222222222222";
  const row = (keys: string[], has_auth_account = true) =>
    ({ has_auth_account, debt_breakdown: keys.map((counterparty_key) => ({ counterparty_key })) }) as never;

  it("opens the debt for a single creditor and home for several", () => {
    expect(getReminderLink(row([a]))).toBe(`/debts/${a}`);
    expect(getReminderLink(row([a, a]))).toBe(`/debts/${a}`);
    expect(getReminderLink(row([a, b]))).toBe("/dashboard");
    expect(getReminderLink(row(["x@example.com"]))).toBe("/dashboard");
    expect(getReminderLink(row([]))).toBe("/dashboard");
    expect(getReminderLink(row([a], false))).toBe("/register");
  });
});
