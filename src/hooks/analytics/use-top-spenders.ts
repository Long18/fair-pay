import { useGetIdentity } from "@refinedev/core";
import { supabaseClient } from "@/utility/supabaseClient";
import { Profile } from "@/modules/profile/types";
import { useEffect, useState, useCallback } from "react";
import { dateUtils } from "@/lib/date-utils";

export interface TopSpender {
  user_id: string;
  user_name: string;
  user_avatar: string | null;
  total_spent: number;
  expense_count: number;
  percentage: number;
}

export interface UseTopSpendersOptions {
  groupId: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
}

export const useTopSpenders = (options: UseTopSpendersOptions) => {
  const {
    groupId,
    startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    endDate = new Date(),
    limit = 10,
  } = options;

  const { data: identity } = useGetIdentity<Profile>();
  const [data, setData] = useState<TopSpender[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchTopSpenders = useCallback(async () => {
    setIsLoading(true);
    try {
      if (!identity?.id || !groupId) {
        setData([]);
        setError(null);
        setIsLoading(false);
        return;
      }

      const { data: result, error: rpcError } = await supabaseClient.rpc(
        "get_top_spenders",
        {
          p_group_id: groupId,
          p_start_date: dateUtils.formatForInput(startDate),
          p_end_date: dateUtils.formatForInput(endDate),
          p_limit: limit,
        }
      );

      if (rpcError) {
        console.error("Error fetching top spenders:", rpcError);
        throw rpcError;
      }

      setData(result || []);
      setError(null);
    } catch (err) {
      console.error("Failed to fetch top spenders:", err);
      setData([]);
      setError(err instanceof Error ? err : new Error("Unknown error"));
    } finally {
      setIsLoading(false);
    }
  }, [identity?.id, groupId, startDate.toISOString(), endDate.toISOString(), limit]);

  useEffect(() => {
    fetchTopSpenders();
  }, [fetchTopSpenders]);

  return { data, isLoading, error, refetch: fetchTopSpenders };
};
