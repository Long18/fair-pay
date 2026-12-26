import { supabaseClient } from "@/utility/supabaseClient";

interface SplitState {
  id: string;
  is_settled: boolean;
  settled_amount: number;
  settled_at: string | null;
}

/** Remember what was already paid, so undoing a bulk settle never wipes a partial payment. */
export async function snapshotSplits(splitIds: string[]): Promise<SplitState[]> {
  if (splitIds.length === 0) return [];
  const { data, error } = await supabaseClient
    .from("expense_splits")
    .select("id, is_settled, settled_amount, settled_at")
    .in("id", splitIds);
  if (error) throw new Error(error.message);
  return (data ?? []) as SplitState[];
}

export async function restoreSplits(snapshot: SplitState[]): Promise<void> {
  const results = await Promise.all(
    snapshot.map(({ id, ...state }) => supabaseClient.from("expense_splits").update(state).eq("id", id)),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);
}
