import { useGetIdentity } from "@refinedev/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { endOfMonth, parse } from "date-fns";
import { dateUtils } from "@/lib/date-utils";
import type { Profile } from "@/modules/profile/types";
import { supabaseClient } from "@/utility/supabaseClient";
import type { PersonalEntry, PersonalEntryInput, SharedShare } from "../types";

const ENTRY_COLUMNS = "id, kind, amount, currency, category, note, entry_date";

interface ShareRow {
  id: string;
  computed_amount: number;
  expenses: { description: string; category: string | null; currency: string; expense_date: string };
}

/** Everything the signed-in user earned and spent in one month (YYYY-MM). */
export function usePersonalLedger(yearMonth: string) {
  const { data: identity } = useGetIdentity<Profile>();
  const userId = identity?.id;
  const queryClient = useQueryClient();
  const from = `${yearMonth}-01`;
  const to = dateUtils.formatForInput(endOfMonth(parse(from, "yyyy-MM-dd", new Date())));

  const entries = useQuery({
    queryKey: ["personal-ledger", "entries", userId, yearMonth],
    enabled: !!userId,
    queryFn: async (): Promise<PersonalEntry[]> => {
      const { data, error } = await supabaseClient
        .from("personal_entries")
        .select(ENTRY_COLUMNS)
        .gte("entry_date", from)
        .lte("entry_date", to)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return ((data ?? []) as PersonalEntry[]).map((row) => ({ ...row, amount: Number(row.amount) }));
    },
  });

  const shares = useQuery({
    queryKey: ["personal-ledger", "shares", userId, yearMonth],
    enabled: !!userId,
    queryFn: async (): Promise<SharedShare[]> => {
      const { data, error } = await supabaseClient
        .from("expense_splits")
        .select("id, computed_amount, expenses!inner(description, category, currency, expense_date)")
        .eq("user_id", userId!)
        .gt("computed_amount", 0)
        .eq("expenses.is_payment", false)
        .gte("expenses.expense_date", from)
        .lte("expenses.expense_date", to);
      if (error) throw new Error(error.message);
      return ((data ?? []) as unknown as ShareRow[]).map((row) => ({
        id: row.id,
        description: row.expenses.description,
        category: row.expenses.category,
        amount: Number(row.computed_amount),
        currency: row.expenses.currency,
        entry_date: row.expenses.expense_date,
      }));
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["personal-ledger", "entries", userId] });

  const addEntry = useMutation({
    mutationFn: async (entry: PersonalEntryInput) => {
      const { error } = await supabaseClient.from("personal_entries").insert(entry);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
  });

  const updateEntry = useMutation({
    mutationFn: async ({ id, ...entry }: PersonalEntry) => {
      const { error } = await supabaseClient.from("personal_entries").update(entry).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
  });

  const deleteEntry = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabaseClient.from("personal_entries").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
  });

  return {
    entries: entries.data ?? [],
    shares: shares.data ?? [],
    isLoading: entries.isLoading || shares.isLoading || !userId,
    isError: entries.isError || shares.isError,
    addEntry,
    updateEntry,
    deleteEntry,
  };
}
