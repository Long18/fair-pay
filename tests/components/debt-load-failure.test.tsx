import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

const state = vi.hoisted(() => ({ error: null as Error | null, identity: { id: "u1", full_name: "An" } }));

vi.mock("@refinedev/core", async (original) => ({
  ...(await original<object>()),
  useGetIdentity: () => ({ data: state.identity, isLoading: false }),
  useGo: () => vi.fn(),
  useOne: () => ({ query: { data: { data: { id: "u2", full_name: "Binh" } }, isLoading: false } }),
}));
vi.mock("@/hooks/balance/use-aggregated-debts", () => ({
  useAggregatedDebts: () => ({ data: [], isLoading: false, error: state.error, refetch: vi.fn() }),
}));
vi.mock("@/hooks/balance/use-payment-claims", () => ({
  usePaymentClaims: () => ({ claims: [], waitingBySplit: {}, incoming: [], outgoing: [], claimsWith: () => [] }),
}));
vi.mock("@/hooks/use-contributing-expenses", () => ({
  useContributingExpenses: () => ({ expenses: [], isLoading: false, error: state.error, refetch: vi.fn() }),
}));
vi.mock("@/hooks/use-enhanced-activity", () => ({
  useEnhancedActivity: () => ({ activities: [], isLoading: false }),
}));
vi.mock("@/hooks/payment/use-debt-payment-payee", () => ({ useDebtPaymentPayee: () => undefined }));
vi.mock("@/lib/rbac", async (original) => ({ ...(await original<object>()), isAdmin: async () => false }));
vi.mock("@/components/debts/debt-breakdown-header", () => ({ DebtBreakdownHeader: () => null }));

import { Dashboard } from "@/pages/dashboard";
import { PersonDebtBreakdown } from "@/pages/person-debt-breakdown";
import { UndoManagerProvider } from "@/contexts/undo-manager";

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <UndoManagerProvider>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/debts/:userId" element={<PersonDebtBreakdown />} />
        </Routes>
      </UndoManagerProvider>
    </MemoryRouter>,
  );
const failure = /Failed to load debts|errorLoadingDebts/;

describe.each([
  ["home", "/", /debt-free|debtFreeTitle/i],
  ["a person's debts", "/debts/u2", /All clear|allClear/i],
])("%s", (_name, path, clear) => {
  beforeEach(() => {
    state.error = null;
  });

  it("says nothing is owed when the list really is empty", async () => {
    open(path);
    await waitFor(() => expect(screen.getByText(clear)).toBeInTheDocument());
    expect(screen.queryByText(failure)).toBeNull();
  });

  it("never says so when the debts could not be loaded", async () => {
    state.error = new Error("offline");
    open(path);
    await waitFor(() => expect(screen.getByText(failure)).toBeInTheDocument());
    expect(screen.queryByText(clear)).toBeNull();
  });
});
