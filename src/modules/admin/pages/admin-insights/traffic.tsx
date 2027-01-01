import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { PanelEmpty } from "../admin-marketing/panel-card";
import { useAdminAccess } from "../../hooks/use-admin-access";
import { Card } from "@/components/ui/card";
import { useMediaQuery } from "@/hooks/ui/use-media-query";
import { cn } from "@/lib/utils";
import { dateUtils } from "@/lib/date-utils";
import { adminPath } from "../../links";
import { useTraffic } from "./api";
import type { InsightKey } from "./copy";
import {
  change,
  dailySeries,
  rate,
  type Dimension,
  type Metric,
  type Metrics,
  type Rank,
} from "./model";
import { useText } from "./use-text";
import { Columns, Cutoff, DateRange, Note, Pick, ReadState, Refresh, SideTabs, Stats, Workspace, type RangeProps } from "./shared";

const dimensions = ["source", "campaign", "medium"] as const;
const metrics = ["sessions", "visitors", "duration", "bounce"] as const;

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

export function TrafficTab(props: RangeProps) {
  const { t, num, percent, duration, day, known, language, capital, pageName } = useText();
  const { canUseDevtool } = useAdminAccess();
  const isLarge = useMediaQuery("(min-width: 1024px)");
  const [params, setParams] = useSearchParams();
  const [metric, setMetric] = useState<Metric>("sessions");
  // An empty campaign or medium is a value of its own: visits without one
  const filters: Record<Dimension, string | null> = {
    source: params.get("source"),
    campaign: params.get("campaign"),
    medium: params.get("medium"),
  };
  const query = useTraffic(props.days, filters);
  const { traffic, daily, days, end } = query.data ?? {};
  const filter = (key: Dimension, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === filters[key]) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const drill = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set("tab", "journeys");
    next.set(key, value);
    setParams(next);
  };
  const today = new Date();
  const utmPath = adminPath("/admin/devtool", {
    tab: "utm",
    view: "metrics",
    campaign: filters.campaign,
    medium: filters.medium,
    from: dateUtils.formatForInput(new Date(today.getFullYear(), today.getMonth(), today.getDate() - props.days + 1)),
    to: dateUtils.formatForInput(today),
  });

  const formats: Record<Metric, (n: number) => string> = { sessions: num, visitors: num, duration, bounce: percent };
  const show = (key: Metric, n: number | null) => (n === null ? "—" : formats[key](n));
  const isCount = metric === "sessions" || metric === "visitors";
  /** A day without visits is zero visits, but it has no length and no bounce rate. */
  const valueOf = (result?: Metrics) => result?.[metric] ?? (isCount ? 0 : null);
  const rows = (daily && days && end ? dailySeries(days, end, daily) : []).map(({ date, current, previous }) => ({
    label: day(date),
    current: valueOf(current),
    previous: valueOf(previous),
  }));
  const peak = rows.reduce<(typeof rows)[number] | undefined>(
    (best, row) => ((row.current ?? 0) > (best?.current ?? 0) ? row : best),
    undefined,
  );

  const toolbar = (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <DateRange {...props} />
      <div className="ml-auto sm:order-last sm:ml-0">
        <Refresh busy={query.isFetching} onClick={query.refetch} />
      </div>
      <div className="grid w-full grid-cols-3 gap-2 sm:ml-auto sm:w-auto sm:max-w-xl sm:flex-1">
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
  );
  if (!traffic || query.isError)
    return (
      <Workspace>
        {toolbar}
        <ReadState error={query.isError} retry={query.refetch} stats={4} />
      </Workspace>
    );

  const delta = (key: Metric) => {
    const moved = change(key, traffic.current[key], traffic.previous[key]);
    if (moved === null) return null;
    const better = typeof moved === "number" && moved !== 0 && moved > 0 === (key !== "bounce");
    const worse = typeof moved === "number" && moved !== 0 && !better;
    return (
      <span
        className={cn(
          "whitespace-nowrap text-xs font-medium tabular-nums text-muted-foreground",
          better && "text-semantic-positive",
          worse && "text-semantic-negative",
        )}
      >
        {moved === "new"
          ? t("new")
          : `${moved > 0 ? "+" : ""}${num(moved)}${key === "bounce" ? ` ${t("points")}` : "%"}`}
      </span>
    );
  };
  const places = (data: Rank | undefined, onSelect?: (value: string) => void) =>
    data ? <Ranking empty="noPlace" data={data} onSelect={onSelect} /> : <PanelEmpty>{t("dailyError")}</PanelEmpty>;
  const visits = [
    {
      value: "sources",
      label: t("source"),
      content: (
        <>
          <Ranking
            data={traffic.source}
            format={known}
            selected={filters.source}
            onSelect={(v) => filter("source", v)}
          />
          {canUseDevtool && (
            <Link to={utmPath} className="block px-2 py-2 text-xs text-primary hover:underline">
              {t("utmLink")}
            </Link>
          )}
        </>
      ),
    },
    { value: "devices", label: t("devices"), content: <Ranking data={traffic.device} format={known} /> },
    { value: "languages", label: t("languages"), content: <Ranking data={traffic.language} format={language} /> },
  ];
  const content = [
    {
      value: "pages",
      label: t("page"),
      content: (
        <Ranking
          data={traffic.pages}
          format={(path) => capital(pageName(path))}
          onSelect={(v) => drill("page", v)}
        />
      ),
    },
    { value: "countries", label: t("countries"), content: places(daily?.country, (v) => drill("country", v)) },
    { value: "cities", label: t("cities"), content: places(daily?.city) },
  ];
  return (
    <Workspace>
      {toolbar}
      <Card className="min-h-0 flex-1 overflow-hidden">
        <Stats
          value={metric}
          onPick={(key) => setMetric(key as Metric)}
          items={metrics.map((key) => ({
            key,
            label: t(key),
            value: show(key, traffic.current[key]),
            detail: delta(key),
            title: `${t("previous")}: ${show(key, traffic.previous[key])}`,
          }))}
        />
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,25rem)] lg:grid-rows-[minmax(0,1fr)]">
          <section className="flex min-h-0 min-w-0 flex-col gap-3 p-3 sm:p-4" aria-label={t(metric)}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="text-sm font-semibold">{t(`${metric}Help`)}</h2>
              {isCount && peak && <Note>{t("busiest", { day: peak.label })}</Note>}
            </div>
            {rows.length ? (
              <Columns rows={rows} current={t("current")} previous={t("previous")} format={formats[metric]} />
            ) : (
              <PanelEmpty>{t("dailyError")}</PanelEmpty>
            )}
            <Note>
              {t("perSession")}: {num(traffic.current.events / (traffic.current.sessions || 1))} ·{" "}
              {t("signedVisitors")}: {num(traffic.current.signed_in)}
            </Note>
          </section>
          <div className="flex min-h-0 min-w-0 flex-col divide-y max-lg:border-t lg:border-l">
            {isLarge ? (
              <>
                <SideTabs label={t("sources")} items={visits} />
                <SideTabs label={t("pages")} items={content} />
              </>
            ) : (
              <SideTabs label={t("sources")} items={[...visits, ...content]} />
            )}
          </div>
        </div>
        <Cutoff of="cutoffTraffic" />
      </Card>
    </Workspace>
  );
}
