import { useQuery } from "@tanstack/react-query";
import { resolveDevBankInfo, resolveDevMomoInfo } from "@/lib/bank/dev-preview-bank-settings";
import { fetchExpensePayeeInfo, fetchPayeePaymentInfo, type PayeePaymentInfo } from "./payee-payment-info";

/** How someone can be paid. With `guestExpenseId` the viewer is signed out and asks through the expense they were sent. */
export function usePayWays(payeeId: string, guestExpenseId?: string) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["pay-ways", guestExpenseId ? "guest" : "user", guestExpenseId ?? payeeId],
    // They may have just added an account because someone asked
    staleTime: 0,
    queryFn: (): Promise<(Partial<PayeePaymentInfo> & { payee_name?: string | null }) | null> => (guestExpenseId ? fetchExpensePayeeInfo(guestExpenseId) : fetchPayeePaymentInfo(payeeId)),
  });
  const bank = resolveDevBankInfo(data?.bank_info ?? null);
  const momo = resolveDevMomoInfo(data?.momo_info ?? null);
  return {
    bank: bank?.bank && bank.account && bank.accountName ? bank : null,
    momo: momo?.accountName?.trim() && momo.phone?.trim() ? momo : null,
    hasSepay: Boolean(data?.sepay_config?.bank_account_number && data.sepay_config.bank_name),
    /** Only known for a signed-out viewer: the page cannot look up who collects the money. */
    payeeName: data?.payee_name,
    ready: !isLoading,
    failed: isError,
  };
}
