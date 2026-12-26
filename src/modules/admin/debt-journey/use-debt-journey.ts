import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabaseClient } from "@/utility/supabaseClient";
import { Ledger, type LedgerExpense, type LedgerSplit, type LedgerVersion } from "./ledger";
import { trackPerson, type JourneyEvent, type JourneyPerson, type JourneyVisit } from "./flow";

/** The release that made these events complete. Older visits would look as if people had stopped early. */
export const TRUSTED_FROM = "2026-12-26T16:30:00+07:00";

interface DebtJourneyResponse {
  known_since: string | null;
  people: JourneyPerson[];
  visits: JourneyVisit[];
  events: JourneyEvent[];
  expenses: LedgerVersion<LedgerExpense>[];
  splits: LedgerVersion<LedgerSplit>[];
}

function groupBy<T>(rows: T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/** Everything the page needs, loaded once, so that no click ever waits. */
export function useDebtJourney(days: number | null, requestedPersonId: string | null) {
  const { data, dataUpdatedAt, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "debt-journey"],
    queryFn: async () => {
      const { data: response, error: rpcError } = await supabaseClient.rpc("admin_get_debt_journey", { p_from: TRUSTED_FROM });
      if (rpcError) throw rpcError;
      return response as DebtJourneyResponse;
    },
    staleTime: 60_000,
    // A refetch in the middle of a replay would move people around under the cursor
    refetchOnWindowFocus: false,
  });

  const source = useMemo(() => data && {
    ledger: new Ledger(data.expenses, data.splits, data.known_since),
    people: new Map(data.people.map((person) => [person.id, person])),
    events: groupBy(data.events, (event) => event.visit_id),
    visits: groupBy(data.visits, (visit) => visit.user_id),
  }, [data]);

  const tracks = useMemo(() => {
    if (!source) return [];
    const since = days === null ? 0 : dataUpdatedAt - days * 86_400_000;
    return [...source.people.values()]
      .filter((person) => person.listed || person.id === requestedPersonId)
      .map((person) => trackPerson(
        person,
        (source.visits.get(person.id) ?? []).filter((visit) => Date.parse(visit.started_at) >= since),
        source.events,
      ));
  }, [source, days, dataUpdatedAt, requestedPersonId]);

  return { source, tracks, loadedAt: dataUpdatedAt, isLoading, error, refetch };
}

export type JourneySource = NonNullable<ReturnType<typeof useDebtJourney>["source"]>;
