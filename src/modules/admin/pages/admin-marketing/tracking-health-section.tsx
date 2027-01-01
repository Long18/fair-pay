import { ALLOWED_TRACKING_EVENT_NAMES } from "@/lib/journey-tracking/allowed-events";
import { AdminMetricCard } from "../../components/AdminMetricCard";
import { useText } from "../admin-insights/use-text";
import { Columns, Panel, ReadState, Refresh } from "../admin-insights/shared";
import { useTrackingHealth } from "./hooks";
import { PanelEmpty } from "./panel-card";

export function TrackingHealthSection() {
  const { t, tAdmin, locale, num } = useText();
  const query = useTrackingHealth(true);
  const { data } = query;
  if (query.isError || !data) return <ReadState error={query.isError} retry={query.refetch} cards={3} />;
  const fired = new Set(data.events.map((row) => row.event_name));
  const silent = ALLOWED_TRACKING_EVENT_NAMES.filter((name) => !fired.has(name));
  const rows = (data.hourly ?? []).map((row) => ({
    ...row,
    label: new Date(row.hour).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
  }));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:gap-3">
        <AdminMetricCard
          variant="plain"
          label={t("events")}
          value={num(data.total_events)}
        />
        <AdminMetricCard variant="plain" label={t("names")} value={num(data.distinct_events)} />
        <AdminMetricCard variant="plain" label={t("silent")} value={num(silent.length)} />
      </div>
      <Panel
        title={tAdmin("marketing.trackingHealth.title")}
        action={<Refresh busy={query.isFetching} onClick={query.refetch} />}
      >
        {rows.length ? (
          <Columns rows={rows} current={t("lastDay")} previous={t("priorDay")} />
        ) : (
          <PanelEmpty>{tAdmin("marketing.trackingHealth.loadError")}</PanelEmpty>
        )}
      </Panel>
      <div className="grid gap-3 md:grid-cols-2">
        <Panel title={tAdmin("marketing.trackingHealth.topEvents")}>
          {!data.events.length && <PanelEmpty>{t("noEvents")}</PanelEmpty>}
          <ol className="max-h-80 divide-y overflow-auto text-sm">
            {data.events.map((row) => (
              <li className="flex justify-between gap-2 py-2 pr-2" key={row.event_name}>
                <span className="break-all font-mono text-xs">{row.event_name}</span>
                <strong className="font-medium tabular-nums">{num(row.count)}</strong>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title={t("silentList")}>
          <ul className="max-h-80 space-y-2 overflow-auto break-all pr-2 font-mono text-xs text-muted-foreground">
            {silent.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          {!silent.length && <PanelEmpty>{t("none")}</PanelEmpty>}
        </Panel>
      </div>
    </div>
  );
}
