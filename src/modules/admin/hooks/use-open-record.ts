import { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabaseClient } from "@/utility/supabaseClient";
import { useAdminParams } from "./use-admin-params";

interface OpenRecordOptions<Row, Raw> {
  resource: string;
  select: string;
  toRow: (raw: Raw) => Row;
  /** The page of the list on screen. A linked record is often not on it, and is then read by itself. */
  rows: Row[];
  /** Extra conditions of the list that a linked record must meet too. Null while they are not known yet. */
  match?: Record<string, string> | null;
}

/** The record in the detail pane, named by `?id=`. */
export function useOpenRecord<Row extends { id: string }, Raw>({ resource, select, toRow, rows, match = {} }: OpenRecordOptions<Row, Raw>) {
  const { params, set } = useAdminParams();
  const client = useQueryClient();
  const id = params.get("id");
  const [opened, setOpened] = useState<Row | null>(null);
  const listed = rows.find((row) => row.id === id);
  if (listed && opened?.id !== id) setOpened(listed);
  const query = useQuery({
    queryKey: ["admin", "record", resource, id, match],
    queryFn: async () => {
      const { data, error } = await supabaseClient.from(resource).select(select).match({ ...match, id }).maybeSingle();
      if (error) throw error;
      return data as Raw | null;
    },
    enabled: !!id && !listed && match !== null,
    retry: false,
  });
  // The last row seen fills the gap while its list moves to another page
  const record = listed ?? (id && query.data ? toRow(query.data) : query.data === undefined && opened?.id === id ? opened : null);
  const close = useCallback(() => set({ id: null }), [set]);
  const refresh = useCallback(() => void client.invalidateQueries({ queryKey: ["admin", "record", resource] }), [client, resource]);
  return { isOpen: !!id, record, missing: !record && (query.isError || query.data === null), close, refresh };
}
