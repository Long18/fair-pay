import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Table, TableHead, TableHeader, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { AdminMetricCard } from "../../components/AdminMetricCard";
import { PanelEmpty } from "../admin-marketing/panel-card";
import { insightsKey, rangeParams, read } from "./api";
import type { InsightKey } from "./copy";
import { rate, returning, type Step, type Cohort } from "./model";
import { useText } from "./use-text";
import { Columns, Cutoff, DateRange, Panel, ReadState, type RangeProps } from "./shared";

const STEPS: InsightKey[] = ["stepStart", "stepPage", "stepLogin", "stepExpense", "stepSettle"];

export function FunnelTab(props: RangeProps) {
  const { t, percent, num } = useText();
  const query = useQuery({
    queryKey: [...insightsKey, "funnel", props.days],
    queryFn: () => read<Step[]>("funnel", rangeParams(props.days)),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const rows = query.data ?? [];
  const start = rows[0]?.visitors ?? 0;
  const end = rows.at(-1)?.visitors ?? 0;
  return (
    <div className="space-y-3">
      <DateRange {...props} />
      <Cutoff of="cutoffFunnel" />
      {!query.data || query.isError ? (
        <ReadState error={query.isError} retry={query.refetch} cards={3} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:gap-3">
            <AdminMetricCard variant="plain" label={t("started")} value={num(start)} />
            <AdminMetricCard variant="plain" label={t("completed")} value={num(end)} />
            <AdminMetricCard
              variant="plain"
              label={t("conversion")}
              value={start ? percent(rate(end, start)) : "—"}
            />
          </div>
          <Panel title={t("funnel")} description={t("funnelHelp")}>
            {start ? (
              <ol className="space-y-4">
                {rows.map((step, index) => {
                  const next = rows[index + 1]?.visitors ?? step.visitors;
                  const share = rate(step.visitors, start);
                  const dropped = step.visitors - next;
                  return (
                    <li key={step.name} className="space-y-1.5">
                      <div className="flex items-baseline gap-2 text-sm">
                        <span className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground">{step.n}</span>
                        <span className="min-w-0 flex-1 truncate font-medium" title={step.name}>
                          {t(STEPS[index])}
                        </span>
                        <span className="tabular-nums text-muted-foreground">{num(step.visitors)}</span>
                        <span className="w-14 text-right font-semibold tabular-nums">{percent(share)}</span>
                      </div>
                      <div className="ml-6 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                      </div>
                      {dropped > 0 && (
                        <p className="ml-6 text-xs tabular-nums text-muted-foreground">
                          {t("dropped", { count: num(dropped), rate: percent(rate(dropped, step.visitors)) })}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <PanelEmpty>{t("noData")}</PanelEmpty>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

export function RetentionTab(props: RangeProps) {
  const { t, day, percent, num } = useText();
  const query = useQuery({
    queryKey: [...insightsKey, "retention", props.days],
    queryFn: () => read<Cohort[]>("retention", rangeParams(props.days)),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const rows = query.data ?? [];
  const overall = returning(rows);
  const columns = Array.from({ length: Math.max(2, ...rows.map((row) => row.weeks.length)) }, (_, i) => i);
  const weekOf = (row: Cohort) => day(new Date(row.cohort + "T12:00:00"));
  const chart = rows.map((row) => ({
    label: weekOf(row),
    current: row.mature ? Math.round(rate(row.weeks[1], row.weeks[0]) * 10) / 10 : null,
  }));
  return (
    <div className="space-y-3">
      <DateRange {...props} />
      <Cutoff of="cutoffRetention" />
      {!query.data || query.isError ? (
        <ReadState error={query.isError} retry={query.refetch} cards={3} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:gap-3">
            <AdminMetricCard variant="plain" label={t("cohorts")} value={num(rows.length)} />
            <AdminMetricCard
              variant="plain"
              label={t("newVisitors")}
              value={num(rows.reduce((n, row) => n + row.weeks[0], 0))}
            />
            <AdminMetricCard
              variant="plain"
              label={t("return")}
              value={overall === null ? "—" : percent(overall)}
            />
          </div>
          <Panel title={t("return")} description={t("returnHelp")}>
            {overall === null ? (
              <PanelEmpty>{rows.length ? t("notMature") : t("noData")}</PanelEmpty>
            ) : (
              <Columns rows={chart} current={t("return")} percent />
            )}
          </Panel>
          {!!rows.length && (
            <Panel title={t("weekly")}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("cohort")}</TableHead>
                    {columns.map((i) => (
                      <TableHead key={i} className="text-center">
                        {i ? t("week", { number: i }) : t("newVisitors")}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.cohort} className="tabular-nums">
                      <TableCell className="font-medium">{weekOf(row)}</TableCell>
                      {columns.map((i) => {
                        const count = row.weeks[i];
                        const value = rate(count, row.weeks[0]);
                        return (
                          <TableCell
                            key={i}
                            className="text-center"
                            title={count?.toString()}
                            style={
                              i && count !== undefined
                                ? {
                                    background: `color-mix(in oklab, var(--primary) ${4 + value * 0.3}%, transparent)`,
                                  }
                                : undefined
                            }
                          >
                            {count === undefined ? "—" : i ? percent(value) : num(count)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
