import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

const { rpc, lastNudge } = vi.hoisted(() => ({ rpc: vi.fn(), lastNudge: vi.fn() }));
vi.mock("@/utility/supabaseClient", () => ({
  supabaseClient: { rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: lastNudge }) }) }) },
}));
vi.mock("@/lib/analytics/track", () => ({ trackEvent: vi.fn() }));
vi.mock("@/lib/bank/dev-preview-bank-settings", () => ({ resolveDevBankInfo: (x: unknown) => x, resolveDevMomoInfo: (x: unknown) => x }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string, values?: Record<string, unknown>) => [key, ...Object.values(values ?? {})].join(" ") }),
}));
vi.mock("../sepay-payment-dialog", () => ({ SepayPaymentDialog: ({ open }: { open: boolean }) => (open ? <p>sepay dialog</p> : null) }));
vi.mock("../pay-pointer", () => ({ PayPointer: () => null }));

import { PayHere } from "../pay-here";

const bank_info = { app: "vcb", bank: "VCB", account: "0123456789", accountName: "TRAN BAO" };
const momo_info = { phone: "0900000000", accountName: "Trần Bảo", qrCodeImageUrl: "momo.png" };
const sepay_config = { bank_account_number: "1", bank_name: "MBBank" };
const onTransferred = vi.fn();

async function show(info: object | null, props: Partial<ComponentProps<typeof PayHere>> = {}) {
  rpc.mockResolvedValue({ data: info, error: null });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PayHere payeeId="p" payeeName="Bảo" creditorName="Bảo" amount={50000} currency="VND" note="note" onTransferred={onTransferred} {...props} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return screen.findByText(/payments\.here\.(ways|none)/);
}
const open = () => fireEvent.click(screen.getByText(/payments\.here\.button/));

describe("PayHere", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastNudge.mockResolvedValue({ data: null, error: null });
  });

  it("names every way the payee can be paid", async () => {
    expect((await show({ bank_info, momo_info })).textContent).toMatch(/Vietcombank payments\.here\.or MoMo/);
  });

  const nudgeButton = () => screen.getByRole<HTMLButtonElement>("button");

  it("lets the debtor ask for an account when the payee has none, once", async () => {
    expect((await show({ bank_info: null, momo_info: null })).textContent).toContain("payments.here.none");
    await waitFor(() => expect(nudgeButton().className).not.toContain("invisible"));
    rpc.mockResolvedValue({ data: { success: true }, error: null });
    fireEvent.click(nudgeButton());
    await screen.findByText("payments.here.nudged Bảo");
    expect(rpc).toHaveBeenLastCalledWith("nudge_payout_account", { p_payee_id: "p" });
    expect(nudgeButton().disabled).toBe(true);
  });

  it.each([[2, true], [4, false]])("remembers a nudge from %i days ago: %s", async (days, asked) => {
    lastNudge.mockResolvedValue({ data: { sent_at: new Date(Date.now() - days * 86_400_000).toISOString() }, error: null });
    await show(null);
    await waitFor(() => expect(nudgeButton().className).not.toContain("invisible"));
    expect(nudgeButton().disabled).toBe(asked);
  });

  it("does not claim it asked when the payee has notifications off", async () => {
    await show(null);
    await waitFor(() => expect(nudgeButton().className).not.toContain("invisible"));
    rpc.mockResolvedValue({ data: { success: false, reason: "muted" }, error: null });
    fireEvent.click(nudgeButton());
    await waitFor(() => expect(nudgeButton().disabled).toBe(false));
    expect(screen.queryByText(/payments\.here\.nudged/)).toBeNull();
  });

  it("gives a signed-out visitor a message to send, and sends nothing itself", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await show({ payee_name: "Long" }, { guest: { expenseId: "e1", people: [] } });
    fireEvent.click(nudgeButton());
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/askText Long .*\/settings\/momo$/)));
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_expense_payee_public", { p_expense_id: "e1" });
    expect(lastNudge).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("does not claim the payee has no account when the question failed", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "function not found" } });
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PayHere payeeId="p" payeeName="Bảo" creditorName="Bảo" amount={0} currency="VND" note="note" guest={{ expenseId: "e1", people: [] }} />
      </QueryClientProvider>,
    );
    expect(container.firstChild).not.toBeNull();
    await waitFor(() => expect(container.firstChild).toBeNull());
  });

  it("opens the slip once the money is sent", async () => {
    await show({ bank_info });
    open();
    expect(screen.getByText("0123456789")).toBeTruthy();
    fireEvent.click(screen.getByText(/payments\.here\.sent/));
    expect(onTransferred).toHaveBeenCalledOnce();
  });

  it("offers SePay only where the page allows it", async () => {
    expect((await show({ sepay_config })).textContent).toContain("payments.here.none");
  });

  it("goes straight to SePay when it is the only way", async () => {
    await show({ sepay_config }, { sepay: { type: "DEBT", id: "p", onPaid: vi.fn() } });
    open();
    expect(screen.getByText("sepay dialog")).toBeTruthy();
  });

  it("asks a signed-out visitor who they are, through the expense, and cannot send a slip", async () => {
    await show({ bank_info, payee_name: "Long" }, { amount: 0, guest: { expenseId: "e1", people: [{ id: "1", name: "Đỗ Hà", amount: 20000 }, { id: "2", name: "Nam", amount: 30000 }] } });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_expense_payee_public", { p_expense_id: "e1" });
    expect(screen.getByText("payments.here.button Long")).toBeTruthy();
    open();
    expect(screen.getByText("payments.here.pickFirst")).toBeTruthy();
    fireEvent.click(screen.getByText("Đỗ Hà"));
    expect(screen.queryByText("payments.here.pickFirst")).toBeNull();
    expect(screen.getByText(/Do Ha note/)).toBeTruthy();
    expect(screen.queryByText(/payments\.here\.sent/)).toBeNull();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/login?to=%2Fexpenses%2Fshow%2Fe1");
  });
});
