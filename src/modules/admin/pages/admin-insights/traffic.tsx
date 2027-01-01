import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { AdminMetricCard } from "../../components/AdminMetricCard";
import { PanelEmpty } from "../admin-marketing/panel-card";
import { useAdminAccess } from "../../hooks/use-admin-access";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { useTraffic } from "./api";
import type { InsightKey } from "./copy";
import {
  change,
  dailySeries,
  rate,
  type Dimension,
  type Metric,
  type Rank,
  type Traffic,
} from "./model";
import { useText } from "./use-text";
import { Columns, Cutoff, Sparkline, DateRange, Panel, Pick, ReadState, Refresh, type RangeProps } from "./shared";

const dimensions = ["source", "campaign", "medium"] as const;
const metrics = ["sessions", "visitors", "duration", "bounce"] as const;
type Series = ReturnType<typeof dailySeries>;

function MetricCard({ metric, traffic, series }: { metric: Metric; traffic: Traffic; series: Series }) {
  const { t, num, percent, duration } = useText();
  const value = traffic.current[metric];
  const previous = traffic.previous[metric];
  const delta = change(metric, value, previous);
  const formatMetric = (n: number | null) =>
    n === null ? "—" : metric === "duration" ? duration(n) : metric === "bounce" ? percent(n) : num(n);
  const detail =
    delta === "new"
      ? t("new")
      : delta === null
        ? ""
        : (delta > 0 ? "+" : "") + num(delta) + (metric === "bounce" ? " " + t("points") : "%");
  const moved = typeof delta === "number" && delta !== 0;
  const better = moved && delta > 0 === (metric !== "bounce");
  return (
    <AdminMetricCard
      variant="plain"
      label={t(metric)}
      value={formatMetric(value)}
      description={t(`${metric}Help`)}
      footer={
        <div className="flex h-[34px] items-center justify-between gap-1 pt-2">
          <span
            title={detail && `${t("previous")}: ${formatMetric(previous)}`}
            className={cn(
              "whitespace-nowrap text-xs font-medium tabular-nums",
              !moved
                ? "text-muted-foreground"
                : better
                  ? "text-semantic-positive"
                  : "text-semantic-negative",
            )}
          >
            {detail}
          </span>
          {series.length > 0 && value !== null && (
            <div aria-hidden className="min-w-0 overflow-hidden">
              <Sparkline values={series.map((row) => row.current?.[metric] ?? 0)} />
            </div>
          )}
        </div>
      }
    />
  );
}

function Ranking({
  data,
  onSelect,
  selected,
  format,
  empty = "noData",
}: {
  empty?: InsightKey;
  data: Rank;
  format?: (label: string) => string;
  onSelect?: (label: string) => void;
  selected?: string | null;
}) {
  const { t, num, percent } = useText();
  if (!data.rows.length) return <PanelEmpty className="min-h-16">{t(empty)}</PanelEmpty>;
  return (
    <ol className="space-y-1">
      {data.rows.map(({ label, count }) => {
        const share = rate(count, data.total);
        const content = (
          <>
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 rounded-md bg-primary/10"
              style={{ width: `${share}%` }}
            />
            <span className="relative min-w-0 flex-1 truncate" title={label}>
              {format?.(label) ?? (label || t("none"))}
            </span>
            <span className="relative font-medium tabular-nums">{num(count)}</span>
            <span className="relative w-14 text-right text-xs tabular-nums text-muted-foreground">
              {percent(share)}
            </span>
          </>
        );
        const classes = "relative flex min-h-9 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm";
        return (
          <li key={label}>
            {onSelect ? (
              <button
                type="button"
                aria-pressed={selected === undefined ? undefined : selected === label}
                className={cn(
                  classes,
                  "cursor-pointer outline-none transition-colors hover:bg-muted active:bg-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-primary",
                )}
                onClick={() => onSelect(label)}
              >
                {content}
              </button>
            ) : (
              <div className={classes}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function DailyChart({ series }: { series: Series }) {
  const { t, day } = useText();
  const [metric, setMetric] = useState<"sessions" | "visitors">("sessions");
  const rows = series.map(({ date, current, previous }) => ({
    label: day(date),
    current: current?.[metric] ?? 0,
    previous: previous?.[metric] ?? 0,
  }));
  const peak = rows.reduce((best, row) => (row.current > best.current ? row : best), rows[0]);
  return (
    <Panel
      title={t("visitsByDay")}
      description={peak?.current ? t("busiest", { day: peak.label }) : undefined}
      action={
        series.length ? (
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={metric}
            onValueChange={(v) => v && setMetric(v as typeof metric)}
            aria-label={t("visitsByDay")}
          >
            <ToggleGroupItem value="sessions" className="h-7 px-2.5 text-xs">
              {t("sessions")}
            </ToggleGroupItem>
            <ToggleGroupItem value="visitors" className="h-7 px-2.5 text-xs">
              {t("visitorSeries")}
            </ToggleGroupItem>
          </ToggleGroup>
        ) : null
      }
    >
      {series.length ? (
        <Columns rows={rows} current={t("current")} previous={t("previous")} />
      ) : (
        <PanelEmpty>{t("dailyError")}</PanelEmpty>
      )}
    </Panel>
  );
}

export function TrafficTab(props: RangeProps) {
  const { t, num, known, language, capital, pageName } = useText();
  const { canUseDevtool } = useAdminAccess();
  const [, setParams] = useSearchParams();
  const [filters, setFilters] = useState<Record<Dimension, string | null>>({
    source: null,
    campaign: null,
    medium: null,
  });
  const query = useTraffic(props.days, filters);
  const { traffic, daily, days, end } = query.data ?? {};
  const series = daily && days && end ? dailySeries(days, end, daily) : [];
  const filter = (key: Dimension, value: string | null) =>
    setFilters((prev) => ({ ...prev, [key]: value === prev[key] ? null : value }));
  const drill = (key: string, value: string) => setParams({ tab: "journeys", [key]: value });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <DateRange {...props} />
        <div className="ml-auto sm:order-last sm:ml-0">
          <Refresh busy={query.isFetching} onClick={query.refetch} />
        </div>
        <div className="grid w-full grid-cols-3 gap-2 sm:ml-auto sm:w-auto sm:flex-1 sm:max-w-xl">
        {dimensions.map((key) => (
          <Pick
            key={key}
            label={t(key)}
            value={filters[key]}
            options={traffic?.options[key] ?? []}
            onChange={(v) => filter(key, v)}
            format={key === "source" ? known : undefined}
          />
        ))}
        </div>
      </div>
      {!traffic || query.isError ? (
        <ReadState error={query.isError} retry={query.refetch} cards={4} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {metrics.map((metric) => (
              <MetricCard key={metric} metric={metric} traffic={traffic} series={series} />
            ))}
          </div>
          <Cutoff of="cutoffTraffic" />
          <DailyChart series={series} />
          <div className="grid gap-3 md:grid-cols-2">
            <Panel
              title={t("sources")}
              action={
                canUseDevtool && (
                  <Link to="/admin/devtool?tab=utm" className="text-xs text-primary hover:underline">
                    {t("utmLink")}
                  </Link>
                )
              }
            >
              <Ranking
                data={traffic.source}
                format={known}
                selected={filters.source}
                onSelect={(v) => filter("source", v)}
              />
            </Panel>
            <Panel title={t("pages")}>
              <Ranking
                data={traffic.pages}
                format={(path) => capital(pageName(path))}
                onSelect={(v) => drill("page", v)}
              />
            </Panel>
            <Panel title={t("devices")}>
              <Ranking data={traffic.device} format={known} />
            </Panel>
            <Panel title={t("languages")}>
              <Ranking data={traffic.language} format={language} />
            </Panel>
            <Panel title={t("places")}>
              {daily ? (
                <div className="grid gap-3 xl:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-xs text-muted-foreground">{t("countries")}</h3>
                    <Ranking empty="noPlace" data={daily.country} onSelect={(value) => drill("country", value)} />
                  </div>
                  <div>
                    <h3 className="mb-2 text-xs text-muted-foreground">{t("cities")}</h3>
                    <Ranking empty="noPlace" data={daily.city} />
                  </div>
                </div>
              ) : (
                <PanelEmpty>{t("dailyError")}</PanelEmpty>
              )}
            </Panel>
            <Panel title={t("engagement")}>
              <dl className="grid grid-cols-2 gap-4">
                {(
                  [
                    ["perSession", traffic.current.events / (traffic.current.sessions || 1)],
                    ["signedVisitors", traffic.current.signed_in],
                  ] as const
                ).map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-xs text-muted-foreground">{t(key)}</dt>
                    <dd className="text-xl font-semibold tabular-nums">{num(value)}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
