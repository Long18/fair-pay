import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Table, TableHead, TableHeader, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { PanelEmpty } from "../admin-marketing/panel-card";
import { insightsKey, rangeParams, read } from "./api";
import type { InsightKey } from "./copy";
import { rate, returning, type Step, type Cohort } from "./model";
import { useText } from "./use-text";
import { Columns, Cutoff, DateRange, Note, ReadState, Stats, Workspace, type RangeProps } from "./shared";

const STEPS: InsightKey[] = ["stepStart", "stepPage", "stepLogin", "stepExpense", "stepSettle"];

/** Side by side, so the eye follows the people who go on and sees where they thin out. */
export function FunnelTab(props: RangeProps) {
  const { t, percent, num } = useText();
  const query = useQuery({
    queryKey: [...insightsKey, "funnel", props.days],
    queryFn: () => read<Step[]>("funnel", rangeParams(props.days)),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const data = query.data ?? [];
  const start = data[0]?.visitors ?? 0;
  const end = data.at(-1)?.visitors ?? 0;
  const steps = data.map((step, index) => {
    const next = data[index + 1]?.visitors ?? step.visitors;
    return {
      ...step,
      label: t(STEPS[index]),
      share: rate(step.visitors, start),
      nextShare: rate(next, start),
      dropped: step.visitors - next,
    };
  });
  const worst = steps.reduce<(typeof steps)[number] | undefined>(
    (most, step) => (step.dropped > (most?.dropped ?? 0) ? step : most),
    undefined,
  );
  return (
    <Workspace>
      <DateRange {...props} />
      {!query.data || query.isError ? (
        <ReadState error={query.isError} retry={query.refetch} stats={4} />
      ) : (
        <Card className="min-h-0 flex-1 overflow-hidden">
          <Stats
            items={[
              { key: "started", label: t("started"), value: num(start) },
              { key: "completed", label: t("completed"), value: num(end) },
              { key: "conversion", label: t("conversion"), value: start ? percent(rate(end, start)) : "—" },
              { key: "worst", label: t("worst"), value: worst ? num(worst.dropped) : "—", detail: worst && <Note>{worst.label}</Note> },
            ]}
          />
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4">
            <h2 className="text-sm font-semibold">{t("funnelHelp")}</h2>
            {start ? (
              <ol className="grid min-h-0 flex-1 gap-4 md:min-h-64 md:grid-cols-5 md:gap-0">
                {steps.map((step, index) => (
                  <li key={step.name} className="flex min-h-0 min-w-0 flex-col gap-1.5">
                    <div className="flex items-baseline gap-2 text-sm md:flex-wrap md:pr-3">
                      <span className="min-w-0 flex-1 truncate font-medium md:basis-full" title={step.name}>
                        {step.n}. {step.label}
                      </span>
                      <span className="font-semibold tabular-nums md:text-lg">{percent(step.share)}</span>
                      <span className="text-xs tabular-nums text-muted-foreground max-md:w-10 max-md:text-right">
                        {num(step.visitors)}
                      </span>
                    </div>
                    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted md:hidden">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${step.share}%` }} />
                    </div>
                    <div aria-hidden className="relative min-h-0 flex-1 border-b max-md:hidden">
                      <div
                        className="absolute bottom-0 left-0 w-3/5 rounded-t-md bg-primary"
                        style={{ height: `${step.share}%` }}
                      />
                      {index < steps.length - 1 && (
                        <div
                          className="absolute inset-y-0 right-0 w-2/5 bg-primary/15"
                          style={{
                            clipPath: `polygon(0 ${100 - step.share}%, 100% ${100 - step.nextShare}%, 100% 100%, 0 100%)`,
                          }}
                        />
                      )}
                    </div>
                    <p
                      className={cn(
                        "text-xs tabular-nums text-muted-foreground md:min-h-8 md:pr-3",
                        step === worst && "font-medium text-semantic-negative",
                      )}
                    >
                      {step.dropped > 0 &&
                        t("dropped", { count: num(step.dropped), rate: percent(rate(step.dropped, step.visitors)) })}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <PanelEmpty>{t("noData")}</PanelEmpty>
            )}
          </div>
          <Cutoff of="cutoffFunnel" />
        </Card>
      )}
    </Workspace>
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
    <Workspace>
      <DateRange {...props} />
      {!query.data || query.isError ? (
        <ReadState error={query.isError} retry={query.refetch} stats={3} />
      ) : (
        <Card className="min-h-0 flex-1 overflow-hidden">
          <Stats
            items={[
              { key: "return", label: t("return"), value: overall === null ? "—" : percent(overall) },
              { key: "new", label: t("newVisitors"), value: num(rows.reduce((n, row) => n + row.weeks[0], 0)) },
              { key: "cohorts", label: t("cohorts"), value: num(rows.length) },
            ]}
          />
          <div className="grid min-h-0 flex-1 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)]">
            <section className="flex min-h-0 min-w-0 flex-col gap-3 p-3 sm:p-4">
              <div>
                <h2 className="text-sm font-semibold">{t("return")}</h2>
                <Note>{t("returnHelp")}</Note>
              </div>
              {overall === null ? (
                <PanelEmpty>{rows.length ? t("notMature") : t("noData")}</PanelEmpty>
              ) : (
                <Columns rows={chart} current={t("return")} format={percent} max={100} />
              )}
            </section>
            {!!rows.length && (
              <section className="flex min-h-0 min-w-0 flex-col gap-3 p-3 max-lg:border-t sm:p-4 lg:border-l">
                <h2 className="text-sm font-semibold">{t("weekly")}</h2>
                <div className="min-h-0 overflow-auto" data-lenis-prevent>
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
                </div>
              </section>
            )}
          </div>
          <Cutoff of="cutoffRetention" />
        </Card>
      )}
    </Workspace>
  );
}
