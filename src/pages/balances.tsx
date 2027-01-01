import { BrandScene } from "@/components/brand/brand-scene";
import { useRef, useState, type ReactNode } from "react";
import { useGetIdentity } from "@refinedev/core";
import { format } from "date-fns";
import { gooeyToast as toast } from "goey-toast";
import type { DateRange as PickedRange } from "react-day-picker";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TopSpenders } from "@/components/reports/top-spenders";
import { CategoryList, categoryRowId } from "@/components/spending/category-list";
import { BlankSheet } from "@/components/spending/paper";
import { PeriodColumns } from "@/components/spending/period-columns";
import { byCategory, columnsOf, mainChange, rangeBefore, rangeOf, sumOf } from "@/components/spending/spending";
import { SpendingMore } from "@/components/spending/spending-more";
import { SpendingSheet } from "@/components/spending/spending-sheet";
import { SpendingToolbar, type SpendingGroup } from "@/components/spending/spending-toolbar";
import { useCategoryName } from "@/components/spending/use-category-name";
import { Button } from "@/components/ui/button";
import { PlusIcon, RefreshCwIcon } from "@/components/ui/icons";
import { PageContainer } from "@/components/ui/page-container";
import { useMySpending } from "@/hooks/analytics/use-my-spending";
import type { DateRangePreset } from "@/hooks/analytics/use-spending-summary";
import { useTopSpenders } from "@/hooks/analytics/use-top-spenders";
import { exportEnhancedReportToCSV } from "@/lib/export/export-csv-enhanced";
import { exportToPDF } from "@/lib/export/export-pdf";
import { exportUserExpensesCsv } from "@/lib/export/fetch-and-export-expenses";
import { formatCurrency } from "@/lib/locale-utils";
import { currentYearMonth, useBudgets } from "@/modules/budgets";
import type { Profile } from "@/modules/profile/types";

function Figure({ over, amount, children }: { over: string; amount?: string; children?: ReactNode }) {
  return (
    <div className="pt-4 text-center">
      <p className="text-sm font-medium text-muted-foreground">{over}</p>
      {amount ? <p className="mt-0.5 text-4xl font-extrabold leading-tight tracking-tight tabular-nums text-foreground sm:text-5xl">{amount}</p> : null}
      {children ? <div className="mx-auto mt-1 max-w-md text-balance text-sm text-muted-foreground">{children}</div> : null}
    </div>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h2 className="text-base font-semibold text-foreground">{children}</h2>;

function GroupSpenders({ group, start, end }: { group: SpendingGroup; start: Date; end: Date }) {
  const { t } = useTranslation();
  const { data, isLoading, error } = useTopSpenders({ groupId: group.id, startDate: start, endDate: end });
  if (error) return null;
  return <TopSpenders title={t("spending.topInGroup", { group: group.name, defaultValue: "Top spenders in {{group}}" })} data={data} isLoading={isLoading} />;
}

/** Where the viewer's own money went. What people owe each other lives on Home. */
export const BalancesPage = () => {
  const { t, i18n } = useTranslation();
  const vi = !!i18n.language?.startsWith("vi");
  const nameOf = useCategoryName();
  const { data: identity } = useGetIdentity<Profile>();
  const sheetRef = useRef<HTMLDivElement>(null);

  const [preset, setPreset] = useState<DateRangePreset>("this_month");
  const [picked, setPicked] = useState<PickedRange>();
  const [group, setGroup] = useState<SpendingGroup>();
  const [openCategory, setOpenCategory] = useState<string | null>(null);

  const custom = picked?.from && picked.to ? { start: picked.from, end: picked.to } : undefined;
  const range = preset === "custom" && !custom ? null : rangeOf(preset, custom);
  const isMonth = preset === "this_month" || preset === "last_month";

  const { data, isPending, isError, refetch } = useMySpending(range, group?.id);
  const { data: before } = useMySpending(rangeBefore(preset), group?.id);
  const { budgets } = useBudgets(isMonth && range ? currentYearMonth(range.start) : undefined);

  const items = data?.items ?? [];
  const total = sumOf(items);
  const categories = byCategory(items);
  const isReady = !!range && !isPending && !isError && items.length > 0;

  let period = "";
  if (range) {
    if (isMonth) {
      period = vi
        ? `tháng ${format(range.start, range.start.getFullYear() === new Date().getFullYear() ? "M" : "M/yyyy")}`
        : format(range.start, "MMMM yyyy");
    } else if (preset === "this_year" || preset === "last_year") {
      period = t("spending.year", { year: format(range.start, "yyyy"), defaultValue: "{{year}}" });
    } else if (preset === "custom") {
      period = `${format(range.start, "dd/MM/yyyy")} – ${format(range.end, "dd/MM/yyyy")}`;
    } else {
      period = t("spending.allTime", "all time");
    }
  }

  const comparison = () => {
    if (!before?.items.length) return "";
    const diff = Math.round(total) - Math.round(sumOf(before.items));
    if (!diff) return "";
    return ` ${t(diff > 0 ? "spending.moreThan" : "spending.lessThan", {
      period: t(`spending.before.${preset}`),
      amount: formatCurrency(diff, "VND"),
      category: nameOf(mainChange(categories, byCategory(before.items), diff)).toLowerCase(),
    })}`;
  };

  const chooseCategory = (id: string) => {
    setOpenCategory(id);
    requestAnimationFrame(() => document.getElementById(categoryRowId(id))?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  const chart = range ? columnsOf(range, items, vi) : { unit: "week" as const, columns: [] };
  const summary = [
    { label: t("spending.myShare", "Your share"), value: formatCurrency(total, "VND") },
    { label: t("analytics.count"), value: String(items.length) },
    { label: t("reports.average"), value: formatCurrency(items.length ? total / items.length : 0, "VND") },
  ];
  const filename = `chi-tieu-${range ? format(range.start, "yyyy-MM-dd") : ""}`;

  const exportExpenses = async () => {
    if (!identity?.id || !range) return;
    try {
      const count = await exportUserExpensesCsv({
        userId: identity.id,
        groupId: group?.id,
        startDate: format(range.start, "yyyy-MM-dd"),
        endDate: format(range.end, "yyyy-MM-dd"),
      });
      toast.success(t("reports.expensesExported", { count }));
    } catch {
      toast.error(t("reports.exportError"));
    }
  };

  const exportSummary = () => {
    exportEnhancedReportToCSV(
      {
        summary,
        categoryBreakdown: categories.map(({ id, sum, items: list }) => ({ category: nameOf(id), amount: sum, count: list.length, percentage: (sum / total) * 100 })),
        trendData: chart.columns.map(({ label, sum, count }) => ({ period: label, amount: sum, count })),
      },
      filename,
    );
  };

  const exportPdf = async () => {
    if (!range) return;
    try {
      await exportToPDF({
        title: t("spending.title", "Spending"),
        dateRange: range,
        chartElements: sheetRef.current ? [sheetRef.current] : [],
        summary,
        tables: [
          {
            title: t("analytics.categoryBreakdown"),
            headers: [t("analytics.category"), t("analytics.amount"), t("analytics.count"), t("analytics.percentage")],
            rows: categories.map(({ id, sum, items: list }) => [nameOf(id), formatCurrency(sum, "VND"), String(list.length), `${((sum / total) * 100).toFixed(2)}%`]),
          },
        ],
      });
    } catch {
      toast.error(t("reports.exportError"));
    }
  };

  const otherCurrencies = data?.otherCurrencyCount ? (
    <p className="mt-1">{t("spending.otherCurrencies", { count: data.otherCurrencyCount, defaultValue: "{{count}} in another currency are not included." })}</p>
  ) : null;

  const renderSheet = () => {
    if (!range) return <><BlankSheet /><Figure over={t("spending.pickRange", "Pick a start and an end date")} /></>;
    if (isPending) {
      return (
        <div role="status" aria-label={t("spending.loading", "Loading spending")}>
          <BlankSheet className="motion-safe:animate-pulse" />
          <Figure over={t("spending.shareIn", { period, defaultValue: "Your share in {{period}}" })}>
            <span className="mx-auto mt-2 block h-11 w-56 rounded-lg bg-muted motion-safe:animate-pulse" />
            <span className="mx-auto mt-3 block h-4 w-64 rounded bg-muted motion-safe:animate-pulse" />
          </Figure>
        </div>
      );
    }
    if (isError) {
      return (
        <div role="alert">
          <BlankSheet><BrandScene name="oops" /></BlankSheet>
          <Figure over={t("spending.loadError", { period, defaultValue: "Could not load spending for {{period}}" })}>
            <p>{t("spending.loadErrorHint", "Check your connection and try again. Your expenses are safe.")}</p>
            <Button className="mt-4 min-h-11 gap-2" onClick={() => void refetch()}>
              <RefreshCwIcon className="size-4" />{t("spending.retry", "Try again")}
            </Button>
          </Figure>
        </div>
      );
    }
    const place = group ? `${group.name}, ${period}` : period;
    if (!items.length) {
      return (
        <>
          <BlankSheet><BrandScene name="expense" /></BlankSheet>
          <Figure over={t("spending.empty", { period: place, defaultValue: "No expenses in {{period}} yet" })}>
            {otherCurrencies ?? <p>{t("spending.emptyHint", "Once you have a share in something, the sheet takes the colour of each category.")}</p>}
            <Button asChild className="mt-4 min-h-11 gap-2">
              <Link to={group ? `/groups/${group.id}/expenses/create` : "/expenses/create"}><PlusIcon className="size-4" />{t("dashboard.addExpense")}</Link>
            </Button>
          </Figure>
        </>
      );
    }
    return (
      <>
        <div ref={sheetRef}><SpendingSheet categories={categories} total={total} onChoose={chooseCategory} /></div>
        <Figure over={t("spending.shareIn", { period: place, defaultValue: "Your share in {{period}}" })} amount={formatCurrency(total, "VND")}>
          {t("spending.counted", { count: items.length, defaultValue: "{{count}} items, both paid and unpaid." })}
          {comparison()}
          {otherCurrencies}
        </Figure>
      </>
    );
  };

  return (
    <PageContainer padding="none" className="lg:py-6">
      <h1 className="sr-only">{t("spending.title", "Spending")}</h1>
      <SpendingToolbar
        preset={preset}
        onPresetChange={(value) => { setPreset(value); setOpenCategory(null); }}
        picked={picked}
        onPick={setPicked}
        group={group}
        onGroupChange={(value) => { setGroup(value); setOpenCategory(null); }}
        canExport={isReady}
        onExportExpenses={() => void exportExpenses()}
        onExportSummary={exportSummary}
        onExportPdf={() => void exportPdf()}
      />

      <div className="pt-6">{renderSheet()}</div>

      {isReady ? (
        <div className="grid gap-x-12 gap-y-8 pt-8 lg:grid-cols-2">
          <section className="min-w-0">
            <Heading>{t("spending.whereItWent", "Where the money went")}</Heading>
            <CategoryList
              categories={categories}
              total={total}
              // A budget covers one month of everything, not one group or a year
              budgets={new Map(isMonth && !group ? budgets.map((budget) => [budget.category, budget.amount]) : [])}
              openId={openCategory}
              onOpenChange={setOpenCategory}
            />
          </section>
          <div className="min-w-0 space-y-8">
            <section>
              <Heading>{t(`spending.by.${chart.unit}`)}</Heading>
              <PeriodColumns columns={chart.columns} />
            </section>
            {group && range ? <GroupSpenders group={group} start={range.start} end={range.end} /> : null}
          </div>
        </div>
      ) : null}

      {range && isPending ? null : <SpendingMore />}
    </PageContainer>
  );
};
