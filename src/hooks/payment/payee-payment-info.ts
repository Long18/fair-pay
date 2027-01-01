import { supabaseClient } from '@/utility/supabaseClient';
import type { BankInfo, MomoInfo } from '@/types/user-settings';

export interface PayeePaymentInfo {
  bank_info: BankInfo | null;
  momo_info: MomoInfo | null;
  qr_code_image_url: string | null;
  /** Never carries the payee's API token. */
  sepay_config: { bank_account_number?: string; bank_name?: string } | null;
}

/** How to pay someone you owe. The server returns nothing for people you share no expense with. */
export async function fetchPayeePaymentInfo(userId: string): Promise<PayeePaymentInfo | null> {
  const { data, error } = await supabaseClient.rpc('get_payee_payment_info', { p_user_id: userId });
  if (error) throw new Error(error.message);
  return (data as PayeePaymentInfo | null) ?? null;
}

type ExpensePayeeInfo = Pick<PayeePaymentInfo, 'bank_info' | 'momo_info'> & { payee_name: string | null };

/**
 * The same for someone who only has the link to an expense. Asked by expense, never by person,
 * and the server answers only while that expense still has an open share.
 */
export async function fetchExpensePayeeInfo(expenseId: string): Promise<ExpensePayeeInfo | null> {
  const { data, error } = await supabaseClient.rpc('get_expense_payee_public' as never, { p_expense_id: expenseId } as never);
  if (error) throw new Error(error.message);
  return (data as ExpensePayeeInfo | null) ?? null;
}
