import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useReportDebtPaid } from "@/hooks/balance/use-report-debt-paid";

const { rpc, registerUndo } = vi.hoisted(() => ({ rpc: vi.fn(), registerUndo: vi.fn() }));

vi.mock("@/utility/supabaseClient", () => ({ supabaseClient: { rpc } }));
vi.mock("@/contexts/undo-manager", () => ({ useUndoManager: () => ({ registerUndo }) }));
vi.mock("goey-toast", () => ({ gooeyToast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/journey-tracking", () => ({ journeyTracking: { trackEvent: vi.fn() } }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const paid = { settlement_id: "s-1", amount: 50000, remaining: 0, offset: 0, notified: true, nothing_due: false };

describe("useReportDebtPaid", () => {
  beforeEach(() => {
    rpc.mockReset();
    registerUndo.mockReset();
  });

  it("records the payment with one call and offers undo", async () => {
    rpc.mockResolvedValue({ data: paid, error: null });
    const onChanged = vi.fn();
    const { result } = renderHook(() => useReportDebtPaid());

    await act(async () => {
      expect(await result.current.reportPaid({ creditorId: "c-1", creditorName: "An" }, onChanged)).toMatchObject({ success: true });
    });

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("report_debt_paid", expect.objectContaining({ p_creditor_id: "c-1", p_request_id: expect.any(String) }));
    expect(onChanged).toHaveBeenCalledTimes(1);

    await registerUndo.mock.calls[0][0].undoFn();
    expect(rpc).toHaveBeenLastCalledWith("undo_debt_paid", { p_settlement_id: "s-1" });
  });

  it("reports a failure and registers no undo", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "nope" } });
    const { result } = renderHook(() => useReportDebtPaid());

    await act(async () => {
      expect(await result.current.reportPaid({ creditorId: "c-1", creditorName: "An" })).toMatchObject({ success: false });
    });
    expect(registerUndo).not.toHaveBeenCalled();
  });
});
