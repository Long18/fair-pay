import { supabaseClient } from "@/utility/supabaseClient";
import { dateUtils } from "@/lib/date-utils";
import { getSplitRemaining } from "@/modules/payments/hooks/use-balance-calculation";

const PAGE_SIZE = 1000;

/** Ids of unpaid shares, counted the same way as the balances screens. */
async function fetchOpenSplitIds(debtorIds: string[], payerIds: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabaseClient
      .from("expense_splits")
      .select("id, computed_amount, settled_amount, expenses!inner(paid_by_user_id, is_payment, expense_date)")
      .in("user_id", debtorIds)
      .in("expenses.paid_by_user_id", payerIds)
      .eq("expenses.is_payment", false)
      .lte("expenses.expense_date", dateUtils.formatForInput(new Date()))
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);

    for (const split of data ?? []) {
      if (getSplitRemaining(split) > 0.01) ids.push(split.id);
    }
    if (!data || data.length < PAGE_SIZE) return ids;
  }
}

/** Both directions between one person and some others, so each pair ends at zero. */
export async function fetchOpenSplitsBetween(personId: string, otherIds: string[]): Promise<string[]> {
  if (otherIds.length === 0) return [];
  const [theirs, mine] = await Promise.all([
    fetchOpenSplitIds(otherIds, [personId]),
    fetchOpenSplitIds([personId], otherIds),
  ]);
  return [...theirs, ...mine];
}
