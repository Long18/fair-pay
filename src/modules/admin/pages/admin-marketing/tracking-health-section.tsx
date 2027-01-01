import { Card } from "@/components/ui/card";
import { ALLOWED_TRACKING_EVENT_NAMES } from "@/lib/journey-tracking/allowed-events";
import { useText } from "../admin-insights/use-text";
import { Columns, ReadState, Refresh, SideTabs, Stats, Workspace } from "../admin-insights/shared";
import { useTrackingHealth } from "./hooks";
import { PanelEmpty } from "./panel-card";

export function TrackingHealthSection() {
  const { t, tAdmin, locale, num } = useText();
  const query = useTrackingHealth(true);
  const { data } = query;
  if (query.isError || !data)
    return (
      <Workspace>
        <ReadState error={query.isError} retry={query.refetch} stats={3} />
      </Workspace>
    );
  const fired = new Set(data.events.map((row) => row.event_name));
  const silent = ALLOWED_TRACKING_EVENT_NAMES.filter((name) => !fired.has(name));
  const rows = (data.hourly ?? []).map((row) => ({
    ...row,
    label: new Date(row.hour).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
  }));
  return (
    <Workspace>
      <Card className="min-h-0 flex-1 overflow-hidden">
        <Stats
          items={[
            { key: "events", label: t("events"), value: num(data.total_events) },
            { key: "names", label: t("names"), value: num(data.distinct_events) },
            { key: "silent", label: t("silent"), value: num(silent.length) },
          ]}
        />
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,25rem)] lg:grid-rows-[minmax(0,1fr)]">
          <section className="flex min-h-0 min-w-0 flex-col gap-3 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{tAdmin("marketing.trackingHealth.title")}</h2>
              <Refresh busy={query.isFetching} onClick={query.refetch} />
            </div>
            {rows.length ? (
              <Columns rows={rows} current={t("lastDay")} previous={t("priorDay")} format={num} />
            ) : (
              <PanelEmpty>{tAdmin("marketing.trackingHealth.loadError")}</PanelEmpty>
            )}
          </section>
          <div className="flex min-h-0 min-w-0 max-lg:h-80 max-lg:border-t lg:border-l">
            <SideTabs
              label={t("events")}
              items={[
                {
                  value: "top",
                  label: tAdmin("marketing.trackingHealth.topEvents"),
                  content: data.events.length ? (
                    <ol className="divide-y px-2">
                      {data.events.map((row) => (
                        <li className="flex justify-between gap-2 py-2" key={row.event_name}>
                          <span className="break-all font-mono text-xs">{row.event_name}</span>
                          <strong className="text-sm font-medium tabular-nums">{num(row.count)}</strong>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <PanelEmpty>{t("noEvents")}</PanelEmpty>
                  ),
                },
                {
                  value: "silent",
                  label: t("silent"),
                  content: silent.length ? (
                    <ul className="space-y-2 break-all p-2 font-mono text-xs text-muted-foreground">
                      {silent.map((name) => (
                        <li key={name}>{name}</li>
                      ))}
                    </ul>
                  ) : (
                    <PanelEmpty>{t("none")}</PanelEmpty>
                  ),
                },
              ]}
            />
          </div>
        </div>
      </Card>
    </Workspace>
  );
}
