import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PauseIcon, PlayIcon } from "@/components/ui/icons";
import { ALLOWED_TRACKING_EVENT_NAMES } from "@/lib/journey-tracking/allowed-events";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { insightsKey, useVisitors } from "./api";
import { isTodayOrYesterday, type Guest } from "./model";
import { useText } from "./use-text";
import { Pick, ReadState, Refresh } from "./shared";
import { VisitorList } from "./visitor-list";

/** Ticks on its own, so the list does not redraw every second. */
function UpdatedAgo({ at }: { at: number }) {
  const { t } = useText();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return t("updated", { seconds: Math.max(0, Math.floor((now - at) / 1000)) });
}

export function LiveTab() {
  const { t, tAdmin, day } = useText();
  const [paused, setPaused] = useState(false);
  const [event, setEvent] = useState<string | null>(null);
  const client = useQueryClient();
  const query = useVisitors(null, true, event, paused);
  const refresh = () => {
    void query.refetch();
    void client.refetchQueries({ queryKey: [...insightsKey, "visitor"], type: "active" });
  };
  const groups = new Map<string, Guest[]>();
  let count = 0;
  for (const row of query.data ?? []) {
    count += row.events;
    const date = new Date(row.last_seen);
    const near = isTodayOrYesterday(date, new Date(query.dataUpdatedAt));
    const label = near ? tAdmin(`common.${near}`) : day(date);
    groups.set(label, [...(groups.get(label) ?? []), row]);
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 sm:max-w-64">
          <Pick label={t("event")} options={ALLOWED_TRACKING_EVENT_NAMES} value={event} onChange={setEvent} />
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (paused) refresh();
            setPaused(!paused);
          }}
        >
          {paused ? <PlayIcon /> : <PauseIcon />}
          {t(paused ? "resume" : "pause")}
        </Button>
        <Refresh busy={query.isFetching && paused} onClick={refresh} />
        <span className="min-h-4 text-xs tabular-nums text-muted-foreground max-sm:basis-full sm:ml-auto">
          {!!query.dataUpdatedAt && !query.isError && (
            <>
              {t("eventCount", { count })} · <UpdatedAgo at={query.dataUpdatedAt} />
            </>
          )}
        </span>
      </div>
      {query.isError || !query.data ? (
        <ReadState error={query.isError} retry={query.refetch} live />
      ) : !groups.size ? (
        <Card>
          <AdminEmptyState scene="sleep" title={t("liveEmpty")} description={t("noVisitorsHelp")} />
        </Card>
      ) : (
        Array.from(groups, ([label, rows]) => (
          <section key={label} className="space-y-1.5">
            <h2 className="px-1 text-xs font-medium text-muted-foreground">{label}</h2>
            <Card className="overflow-hidden">
              <VisitorList rows={rows} live={{ paused, event }} now={query.dataUpdatedAt} />
            </Card>
          </section>
        ))
      )}
    </div>
  );
}
