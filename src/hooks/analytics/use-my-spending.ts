import { useGetIdentity } from "@refinedev/core";
import { useQuery } from "@tanstack/react-query";
import type { SpendingItem } from "@/components/spending/spending";
import { dateUtils } from "@/lib/date-utils";
import type { Profile } from "@/modules/profile/types";
import { supabaseClient } from "@/utility/supabaseClient";
import type { DateRange } from "./use-spending-summary";

const PAGE_SIZE = 1000;

interface MySpending {
  items: SpendingItem[];
  /** Shares in another currency, which cannot be added to a total in VND. */
  otherCurrencyCount: number;
}

async function fetchMySpending(userId: string, from: string, to: string, groupId?: string): Promise<MySpending> {
  const result: MySpending = { items: [], otherCurrencyCount: 0 };
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabaseClient
      .from("expense_splits")
      .select("id, computed_amount, expenses!inner(id, description, category, currency, expense_date, group_id, is_payment)")
      .eq("user_id", userId)
      .eq("expenses.is_payment", false)
      .gte("expenses.expense_date", from)
      .lte("expenses.expense_date", to);
    if (groupId) query = query.eq("expenses.group_id", groupId);
    const { data, error } = await query.order("id").range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);

    for (const split of data ?? []) {
      // The generated types read a to-one join as a list
      const expense = (Array.isArray(split.expenses) ? split.expenses[0] : split.expenses) as {
        id: string; description: string; category: string | null; currency: string | null; expense_date: string;
      };
      const share = Number(split.computed_amount) || 0;
      if (share <= 0) continue;
      if ((expense.currency ?? "VND") !== "VND") {
        result.otherCurrencyCount += 1;
        continue;
      }
      result.items.push({
        id: expense.id,
        title: expense.description,
        share,
        date: expense.expense_date.slice(0, 10),
        category: expense.category?.trim() || "Other",
      });
    }
    if (!data || data.length < PAGE_SIZE) return result;
  }
}

/** The viewer's own share of every expense in a period. Money sent to pay a debt back is not spending. */
export function useMySpending(range: DateRange | null, groupId?: string) {
  const { data: identity } = useGetIdentity<Profile>();
  const userId = identity?.id;
  const from = range && dateUtils.formatForInput(range.start);
  const to = range && dateUtils.formatForInput(range.end);

  return useQuery({
    queryKey: ["my-spending", userId, from, to, groupId ?? null],
    enabled: !!userId && !!range,
    queryFn: () => fetchMySpending(userId!, from!, to!, groupId),
    staleTime: 0,
  });
}
