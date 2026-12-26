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
