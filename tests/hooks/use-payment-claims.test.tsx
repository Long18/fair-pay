import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePaymentClaims } from "@/hooks/balance/use-payment-claims";

const { rpc, rows, registerUndo, toast } = vi.hoisted(() => ({
  rpc: vi.fn(),
  rows: { current: [] as unknown[] },
  registerUndo: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock("@/utility/supabaseClient", () => {
  const query: Record<string, unknown> = { limit: async () => ({ data: rows.current, error: null }) };
  for (const step of ["select", "or", "order"]) query[step] = () => query;
  return { supabaseClient: { rpc, from: () => query } };
});
vi.mock("@refinedev/core", async (original) => ({ ...(await original<object>()), useGetIdentity: () => ({ data: { id: "me" } }) }));
vi.mock("@/contexts/undo-manager", () => ({ useUndoManager: () => ({ registerUndo }) }));
vi.mock("goey-toast", () => ({ gooeyToast: toast }));
vi.mock("@/lib/analytics/track", () => ({ trackEvent: vi.fn() }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const row = (id: string, debtor_id: string, creditor_id: string, status = "waiting") => ({
  id, debtor_id, creditor_id, status, amount: "100000", offset_amount: "0", currency: "VND", received: null,
  items: [{ split_id: `split-${id}`, expense_id: "e", description: "Dinner", amount: "100000" }],
  debtor: { full_name: "Debtor", avatar_url: null }, creditor: null,
  created_at: "2026-12-30T00:00:00Z", answered_at: null, reminded_at: null,
});
const setup = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => usePaymentClaims(), { wrapper });
  await waitFor(() => expect(result.current.claims).toHaveLength(rows.current.length));
  return result;
};
const report = { creditorId: "an", creditorName: "An", splitIds: ["s1"], currency: "VND", offset: true, requestId: "r1" };

describe("usePaymentClaims", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rows.current = [row("in", "an", "me"), row("out", "me", "an"), row("old", "an", "me", "confirmed")];
  });

  it("splits claims by side and knows which shares are waiting", async () => {
    const result = await setup();
    expect(result.current.incoming.map((claim) => claim.id)).toEqual(["in"]);
    expect(result.current.outgoing.map((claim) => claim.id)).toEqual(["out"]);
    expect(result.current.waitingBySplit).toEqual({ "split-in": 100000, "split-out": 100000 });
  });

  it("only reports the payment, it never settles it", async () => {
    rpc.mockResolvedValue({ data: { success: true, items: 1, remaining: 0 }, error: null });
    const result = await setup();
    await act(async () => expect(await result.current.report(report)).toBe(true));
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["report_debt_claim"]);
    expect(rpc).toHaveBeenCalledWith("report_debt_claim", expect.objectContaining({ p_creditor_id: "an", p_split_ids: ["s1"], p_amount: null, p_request_id: "r1" }));
  });

  it("says so when nothing is left to report, and when the call fails", async () => {
    const result = await setup();
    rpc.mockResolvedValueOnce({ data: { success: true, nothing_due: true }, error: null });
    await act(async () => expect(await result.current.report(report)).toBe(false));
    expect(toast.info).toHaveBeenCalledWith("debts.paidNothingDue");
    rpc.mockResolvedValueOnce({ data: null, error: { message: "offline" } });
    await act(async () => expect(await result.current.report(report)).toBe(false));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("sends full, short and not received as three different answers, and can take one back", async () => {
    rpc.mockResolvedValue({ data: { success: true }, error: null });
    const result = await setup();
    const claim = result.current.incoming[0];
    await act(async () => {
      await result.current.answer(claim, 100000);
      await result.current.answer(claim, 40000);
      await result.current.answer(claim, 0);
    });
    expect(rpc.mock.calls.map(([, args]) => args.p_received)).toEqual([null, 40000, 0]);
    result.current.offerUndo(claim, 100000);
    await act(async () => registerUndo.mock.calls[0][0].undoFn());
    expect(rpc).toHaveBeenLastCalledWith("undo_debt_claim_answer", { p_claim_id: "in" });
  });
});
