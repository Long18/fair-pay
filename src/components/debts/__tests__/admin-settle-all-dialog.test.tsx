import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSettleAllDialog } from "../admin-settle-all-dialog";

const { rpc, registerUndo, rows } = vi.hoisted(() => ({
  rpc: vi.fn(),
  registerUndo: vi.fn(),
  rows: { theirs: [] as unknown[], mine: [] as unknown[] },
}));

vi.mock("@/utility/supabaseClient", () => ({
  supabaseClient: {
    rpc,
    from: () => {
      let debtors: string[] = [];
      const query = {
        select: () => query,
        in: (column: string, ids: string[]) => {
          if (column === "user_id") debtors = ids;
          return query;
        },
        eq: () => query,
        lte: () => query,
        order: () => query,
        range: async () => ({ data: debtors.includes("me") ? rows.mine : rows.theirs, error: null }),
      };
      return query;
    },
  },
}));
vi.mock("@/contexts/undo-manager", () => ({ useUndoManager: () => ({ registerUndo }) }));
vi.mock("@/lib/settlement-events", () => ({ dispatchSettlementEvent: vi.fn(), trackSettlementCompleted: vi.fn() }));
vi.mock("goey-toast", () => ({ gooeyToast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }) }));

const setup = () => {
  const onOpenChange = vi.fn();
  const onSettled = vi.fn();
  render(
    <AdminSettleAllDialog open onOpenChange={onOpenChange} viewerId="me" personIds={["an"]} description="d" onSettled={onSettled} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Settle All" }));
  return { onOpenChange, onSettled };
};

describe("AdminSettleAllDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rows.theirs = [
      { id: "open", computed_amount: 100, settled_amount: 40 },
      { id: "paid", computed_amount: 100, settled_amount: 100 },
    ];
    rows.mine = [{ id: "mine", computed_amount: 30, settled_amount: 0 }];
  });

  it("settles what is still open in both directions and can take it back", async () => {
    rpc.mockResolvedValue({ data: { settlement_id: "s1" }, error: null });
    const { onOpenChange, onSettled } = setup();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(rpc).toHaveBeenCalledWith("settle_splits_batch", { p_split_ids: ["open", "mine"] });
    expect(onSettled).toHaveBeenCalledTimes(1);

    await registerUndo.mock.calls[0][0].undoFn();
    expect(rpc).toHaveBeenLastCalledWith("undo_admin_settle", { p_settlement_id: "s1" });
  });

  it("stays open when the server refuses", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("Admins only") });
    const { onOpenChange, onSettled } = setup();

    await waitFor(() => expect(screen.getByRole("button", { name: "Settle All" })).toBeEnabled());
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
    expect(registerUndo).not.toHaveBeenCalled();
  });
});
