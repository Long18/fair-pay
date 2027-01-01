import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabaseClient } from "@/utility/supabaseClient";
import { TRUSTED_FROM } from "../../debt-journey/use-debt-journey";
import { groupVisitors, type Daily, type Days, type Detail, type Dimension, type Traffic, type Visitor } from "./model";

export const insightsKey = ["admin", "insights"] as const;

export async function read<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabaseClient.rpc(`admin_insights_${name}`, params);
  if (error) throw error;
  if (data == null) throw new Error("Missing Insights response");
  return data as T;
}

export function rangeParams(days: Days) {
  return {
    p_days: days,
    p_until: new Date().toISOString(),
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    p_since: TRUSTED_FROM,
  };
}

export function useTraffic(days: Days, filters: Record<Dimension, string | null>) {
  return useQuery({
    queryKey: [...insightsKey, "traffic", days, filters],
    queryFn: async () => {
      const params = {
        ...rangeParams(days),
        p_source: filters.source,
        p_medium: filters.medium,
        p_campaign: filters.campaign,
      };
      const [traffic, daily] = await Promise.all([
        read<Traffic>("traffic", params),
        read<Daily>("daily", params).catch(() => null),
      ]);
      return { traffic, daily, days, end: params.p_until };
    },
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

export function useVisitors(page: string | null, live = false, event: string | null = null, paused = false) {
  return useQuery({
    queryKey: [...insightsKey, "visitors", page, live, event],
    queryFn: () => read<Visitor[]>("visitors", { p_page: page, p_live: live, p_event: event }),
    select: groupVisitors,
    refetchInterval: live && !paused ? 5000 : false,
    refetchOnMount: true,
    staleTime: 0,
    retry: false,
  });
}

const visitorQuery = (ids: string[], live: boolean, event: string | null) => ({
  queryKey: [...insightsKey, "visitor", ids, live, event],
  queryFn: () => read<Detail>("visitor", { p_visitors: ids, p_live: live, p_event: event }),
});

export function useVisitor(ids: string[], live = false, event: string | null = null, paused = false) {
  return useQuery({
    ...visitorQuery(ids, live, event),
    enabled: ids.length > 0,
    refetchInterval: live && !paused ? 5000 : false,
    staleTime: 0,
    retry: false,
  });
}

/** Reads a visitor as soon as the pointer or the focus is on their row, so the story is there on click. */
export function usePrefetchVisitor(live = false, event: string | null = null) {
  const client = useQueryClient();
  return (ids: string[]) => void client.prefetchQuery({ ...visitorQuery(ids, live, event), staleTime: 15_000 });
}
