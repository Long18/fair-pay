import React, { lazy, Suspense, useMemo, useState, useRef } from "react";
import { useGetIdentity, useList } from "@refinedev/core";
import { format } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { DateRange } from "react-day-picker";

// Hooks – balance & debts
import { useAggregatedDebts, type AggregatedDebt } from "@/hooks/balance/use-aggregated-debts";
import { useBalance } from "@/hooks/balance/useBalance";
import { usePersistedState } from "@/hooks/settings/use-persisted-state";

// Hooks – spending / reports
import {
  DateRange as DateRangeType,
  DateRangePreset,
  useSpendingSummary,
} from "@/hooks/analytics/use-spending-summary";
import { useCategoryBreakdown } from "@/hooks/analytics/use-category-breakdown";
import { useSpendingTrend } from "@/hooks/analytics/use-spending-trend";
import { useSpendingComparison } from "@/hooks/analytics/use-spending-comparison";
import { useTopCategories } from "@/hooks/analytics/use-top-categories";
import { useTopSpenders } from "@/hooks/analytics/use-top-spenders";
import { useSpendingInsights } from "@/hooks/analytics/use-spending-insights";

// Layout primitives
import { PageContainer } from "@/components/ui/page-container";
import { PageContent } from "@/components/ui/page-content";
// UI components
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { LoadingBeam } from "@/components/ui/loading-beam";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Report chart components (DO NOT modify)
import {
  CategoryPieChart,
  SpendingTrendChart,
  SpendingSummaryStats,
} from "@/components/reports";
import { BarChart } from "@/components/reports/bar-chart";
import { ComparisonChart } from "@/components/reports/comparison-chart";
import { CategoryBreakdownTable } from "@/components/reports/category-breakdown-table";
import { InsightsPanel } from "@/components/reports/insights-panel";
import { TopSpenders } from "@/components/reports/top-spenders";

// Dashboard components (DO NOT modify)
import { SimplifiedDebts } from "@/components/dashboard/balance/simplified-debts";

// Types & utilities
import { Profile } from "@/modules/profile/types";
import { Group } from "@/modules/groups/types";
import { formatNumber } from "@/lib/locale-utils";
import { exportEnhancedReportToCSV } from "@/lib/export/export-csv-enhanced";
import { exportToPDF } from "@/lib/export/export-pdf";
import { exportUserExpensesCsv } from "@/lib/export/fetch-and-export-expenses";
import { BudgetSection, CategoriesTemplatesSection } from "@/modules/budgets";
import { ScrollReveal, StaggerChildren } from "@/lib/motion";

// Icons
import {
  RefreshCwIcon,
  AlertCircleIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FileTextIcon,
  CalendarIcon,
  ActivityIcon,
  TrendingUpIcon,
} from "@/components/ui/icons";

import { dispatchSettlementEvent } from "@/lib/settlement-events";
import { AdminSettleAllDialog } from "@/components/debts/admin-settle-all-dialog";
import { isAdmin } from "@/lib/rbac";
import { useTranslation } from "react-i18next";
import { gooeyToast as toast } from "goey-toast";

const PondGamesPanel = lazy(() =>
  import("@/components/pond-hero").then((m) => ({ default: m.PondGamesPanel })),
);

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type SortField = "amount" | "name";
type SortDirection = "asc" | "desc";
type MergedTab = "charts" | "breakdown" | "balances" | "spenders" | "games";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getDateRangeForPreset(preset: DateRangePreset): DateRangeType {
  const now = new Date();
  switch (preset) {
    case "this_month":
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
      };
    case "last_month":
      return {
        start: new Date(now.getFullYear(), now.getMonth() - 1, 1),
        end: new Date(now.getFullYear(), now.getMonth(), 0),
      };
    case "this_year":
      return {
        start: new Date(now.getFullYear(), 0, 1),
        end: new Date(now.getFullYear(), 11, 31),
      };
    case "last_year":
      return {
        start: new Date(now.getFullYear() - 1, 0, 1),
        end: new Date(now.getFullYear() - 1, 11, 31),
      };
    case "all_time":
      return { start: new Date(2020, 0, 1), end: now };
    default:
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
      };
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Unified Reports & Balances page.
 *
 * Merges all functionality from the former ReportsPage and BalancesPage into
 * a single view at /balances.  A shared date-range filter drives both the
 * spending-analytics charts and the balance/settlement cards.
 *
 * @deprecated reports.tsx – functionality migrated here.
 */
export const BalancesPage = () => {
  // ── identity & navigation ──────────────────────────────────────────────
  const { data: identity } = useGetIdentity<Profile>();
  const { t, i18n } = useTranslation();
  const dateLocale = i18n.language?.startsWith("vi") ? vi : enUS;
  const chartsRef = useRef<HTMLDivElement>(null);

  // ── filter state (from reports) ────────────────────────────────────────
  const [preset, setPreset] = useState<DateRangePreset>("this_month");
  const [customRange, setCustomRange] = useState<DateRange>();
  const [selectedGroupId, setSelectedGroupId] = useState<string | undefined>();
  const [chartType, setChartType] = useState<"pie" | "bar">("pie");
  const [showComparison, setShowComparison] = useState(false);

  // ── balances state ─────────────────────────────────────────────────────
  const [sortField, setSortField] = useState<SortField>("amount");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [settleAllDialogOpen, setSettleAllDialogOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSettling, setIsSettling] = useState(false);
  const [adminSettleOpen, setAdminSettleOpen] = useState(false);
  const [userIsAdmin, setUserIsAdmin] = useState(false);

  React.useEffect(() => {
    if (identity?.id) void isAdmin().then(setUserIsAdmin);
  }, [identity?.id]);
  const [activeTab, setActiveTab] = usePersistedState<MergedTab>(
    "balances-merged-tab",
    "charts"
  );
  // sub-tab inside the Balances tab
  const [balancesSubTab, setBalancesSubTab] = usePersistedState<"you-owe" | "owed-to-you">(
    "balances-sub-tab",
    "you-owe"
  );

  // ── derived date range ─────────────────────────────────────────────────
  const dateRange: DateRangeType | undefined =
    customRange?.from && customRange?.to
      ? { start: customRange.from, end: customRange.to }
      : undefined;

  const actualDateRange = useMemo(
    () => dateRange || getDateRangeForPreset(preset),
    [dateRange, preset]
  );

  // ── groups list ────────────────────────────────────────────────────────
  const { query: groupsQuery } = useList<Group>({
    resource: "groups",
    pagination: { mode: "off" },
    meta: { select: "id, name" },
  });
  const groups = groupsQuery.data?.data || [];

  // ── spending / reports hooks ───────────────────────────────────────────
  const { summary, isLoading: summaryLoading } = useSpendingSummary(
    preset,
    dateRange,
    selectedGroupId
  );
  const { breakdown, isLoading: breakdownLoading } = useCategoryBreakdown(
    preset,
    dateRange,
    selectedGroupId
  );
  const { trend, isLoading: trendLoading } = useSpendingTrend(
    preset,
    dateRange,
    selectedGroupId
  );
  const { data: comparison, isLoading: comparisonLoading } = useSpendingComparison({
    currentStart: actualDateRange.start,
    currentEnd: actualDateRange.end,
    groupId: selectedGroupId,
  });
  const { data: topCategories, isLoading: topCategoriesLoading } = useTopCategories({
    startDate: actualDateRange.start,
    endDate: actualDateRange.end,
    groupId: selectedGroupId,
    limit: 10,
  });
  const { data: topSpenders = [], isLoading: topSpendersLoading } = useTopSpenders({
    groupId: selectedGroupId || "",
    startDate: actualDateRange.start,
    endDate: actualDateRange.end,
    limit: 10,
  });
  const { insights, isLoading: insightsLoading } = useSpendingInsights({
    preset,
    customRange: dateRange,
    groupId: selectedGroupId,
  });

  // ── balance / debts hooks (dateRange wired; server-side filtering pending) ─
  const { data: debts = [], isLoading: debtsLoading, error: debtsError, refetch } = useAggregatedDebts({
    dateRange: dateRange,
  });
  const { totalOwedToMe, totalIOwe, refetch: refetchBalance } = useBalance();

  // ── derived balance data ───────────────────────────────────────────────
  const sortedDebts = useMemo(() => {
    const sorted = [...debts];
    sorted.sort((a, b) => {
      let aVal: number | string;
      let bVal: number | string;
      if (sortField === "amount") {
        aVal = a.amount;
        bVal = b.amount;
      } else {
        aVal = a.counterparty_name.toLowerCase();
        bVal = b.counterparty_name.toLowerCase();
      }
      if (typeof aVal === "string" && typeof bVal === "string") {
        return sortDirection === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      }
      return sortDirection === "asc"
        ? (aVal as number) - (bVal as number)
        : (bVal as number) - (aVal as number);
    });
    return sorted;
  }, [debts, sortField, sortDirection]);

  const iOwe = sortedDebts.filter((d: AggregatedDebt) => d.i_owe_them);
  const owedToMe = sortedDebts.filter((d: AggregatedDebt) => !d.i_owe_them);

  // ── aggregate loading flags ───────────────────────────────────────────
  const isReportsLoading =
    summaryLoading || breakdownLoading || trendLoading || comparisonLoading || topCategoriesLoading || insightsLoading;
  const isBalancesLoading = debtsLoading;

  // ── handlers ───────────────────────────────────────────────────────────
  const handlePresetChange = (value: string) => {
    setPreset(value as DateRangePreset);
    if (value !== "custom") setCustomRange(undefined);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refetch(), refetchBalance()]);
      toast.success(t("balances.refreshSuccess", "Balances refreshed successfully"));
    } catch {
      toast.error(t("balances.refreshError", "Failed to refresh balances"));
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSettleAll = async () => {
    if (!identity?.id) return;
    const creditors = iOwe.filter((debt) => debt.counterparty_id != null);
    if (creditors.length === 0) return;
    setIsSettling(true);
    try {
      const { supabaseClient } = await import("@/utility/supabaseClient");
      const results = await Promise.all(
        creditors.map((debt) =>
          supabaseClient.rpc("report_debt_paid", { p_creditor_id: debt.counterparty_id }),
        ),
      );
      const failedCount = results.filter((result) => result.error).length;
      if (failedCount > 0) {
        toast.error(
          t("balances.payAllPartlyFailed", "{{count}} people could not be marked as paid. Try again.", {
            count: failedCount,
          }),
        );
      } else {
        toast.success(t("balances.payAllSuccess", "Marked everything as paid. Everyone has been told."));
        setSettleAllDialogOpen(false);
      }
      dispatchSettlementEvent();
      refetch();
      refetchBalance();
    } catch {
      toast.error(t("balances.settleAllError", "Failed to settle all debts"));
    } finally {
      setIsSettling(false);
    }
  };

  // ── export handlers ────────────────────────────────────────────────────
  const handleExportCSV = () => {
    exportEnhancedReportToCSV(
      {
        summary: [
          { label: t("reports.totalSpent"), value: `${summary.totalSpent} ₫` },
          { label: t("reports.totalReceived"), value: `${summary.totalReceived} ₫` },
          { label: t("reports.balance"), value: `${summary.netBalance} ₫` },
          { label: t("analytics.totalExpenses"), value: `${summary.expenseCount}` },
          { label: t("reports.average"), value: `${summary.averageExpense} ₫` },
          { label: t("balances.youOwe"), value: `${totalIOwe} ₫` },
          { label: t("balances.owedToYou"), value: `${totalOwedToMe} ₫` },
        ],
        categoryBreakdown: breakdown,
        trendData: trend.map((item) => ({
          period: item.label,
          amount: item.amount,
          count: item.count,
        })),
        topSpenders: selectedGroupId
          ? topSpenders.map((s) => ({
              name: s.user_name,
              amount: s.total_spent,
              count: s.expense_count,
              percentage: s.percentage,
            }))
          : undefined,
      },
      `reports-balances-${format(new Date(), "yyyy-MM-dd")}`
    );
  };

  const handleExportPDF = async () => {
    const chartElements: HTMLElement[] = [];
    if (chartsRef.current) {
      chartsRef.current.querySelectorAll("[data-chart]").forEach((el) => {
        if (el instanceof HTMLElement) chartElements.push(el);
      });
    }
    await exportToPDF({
      title: t("reports.exportTitle"),
      dateRange: actualDateRange,
      chartElements,
      summary: [
        { label: t("reports.totalSpent"), value: `${summary.totalSpent} ₫` },
        { label: t("reports.totalReceived"), value: `${summary.totalReceived} ₫` },
        { label: t("reports.balance"), value: `${summary.netBalance} ₫` },
        { label: t("analytics.totalExpenses"), value: `${summary.expenseCount}` },
        { label: t("reports.average"), value: `${Math.round(summary.averageExpense)} ₫` },
        { label: t("balances.youOwe"), value: `${totalIOwe} ₫` },
        { label: t("balances.owedToYou"), value: `${totalOwedToMe} ₫` },
      ],
      tables: [
        {
          title: t("analytics.categoryBreakdown"),
          headers: [
            t("analytics.category"),
            t("analytics.amount"),
            t("analytics.count"),
            t("analytics.percentage"),
          ],
          rows: breakdown.map((item) => [
            item.category,
            `${item.amount} ₫`,
            `${item.count}`,
            `${item.percentage.toFixed(2)}%`,
          ]),
        },
      ],
    });
  };

  const handleExportExpensesCsv = async () => {
    if (!identity?.id) return;
    try {
      const count = await exportUserExpensesCsv({
        userId: identity.id,
        groupId: selectedGroupId,
        startDate: format(actualDateRange.start, "yyyy-MM-dd"),
        endDate: format(actualDateRange.end, "yyyy-MM-dd"),
      });
      toast.success(
        t("reports.expensesExported", "Exported {{count}} expenses", { count }),
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t("reports.exportError", "Failed to export expenses"),
      );
    }
  };

  // Determine whether Top Spenders tab should be visible
  const showSpenders = !!selectedGroupId;

  // If user is on "spenders" tab but group is deselected, fall back to charts
  React.useEffect(() => {
    if (activeTab === "spenders" && !showSpenders) {
      setActiveTab("charts");
    }
  }, [activeTab, showSpenders, setActiveTab]);

  // ── render ─────────────────────────────────────────────────────────────
  return (
    <PageContainer padding="none" variant="default">
      <PageContent>
        <StaggerChildren className="flex flex-col gap-4">
        <h1 className="sr-only">{t("analytics.spendingInsights", "Spending Insights")}</h1>

        {/* ──────────────────────────────────────────────────────────────
            ERROR BANNER
        ────────────────────────────────────────────────────────────── */}
        {debtsError && (
          <Alert variant="destructive">
            <AlertCircleIcon className="h-4 w-4" />
            <AlertDescription>
              {t("balances.loadError", "Failed to load balances. Please try refreshing the page.")}
            </AlertDescription>
          </Alert>
        )}

        {/* ──────────────────────────────────────────────────────────────
            FILTER TOOLBAR – compact horizontal bar
        ────────────────────────────────────────────────────────────── */}
        <ScrollReveal direction="up">
        <div className="rounded-xl border border-border/60 bg-card p-3 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Time Period */}
            <Select value={preset} onValueChange={handlePresetChange}>
              <SelectTrigger
                id="time-period"
                className="h-8 w-auto min-w-[130px] text-xs border-border bg-card rounded-lg px-3 shadow-none focus:ring-1 focus:ring-primary/30"
              >
                <CalendarIcon className="h-4 w-4 mr-1.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="this_month">{t("analytics.thisMonth")}</SelectItem>
                <SelectItem value="last_month">{t("analytics.lastMonth")}</SelectItem>
                <SelectItem value="this_year">{t("analytics.thisYear")}</SelectItem>
                <SelectItem value="last_year">{t("analytics.lastYear")}</SelectItem>
                <SelectItem value="all_time">{t("analytics.allTime")}</SelectItem>
                <SelectItem value="custom">{t("analytics.custom")}</SelectItem>
              </SelectContent>
            </Select>

            {/* Custom date picker – only when "custom" preset */}
            {preset === "custom" && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="date-range"
                    variant="outline"
                    className={cn(
                      "h-8 text-xs justify-start font-normal rounded-lg shadow-none border-border focus:ring-1 focus:ring-primary/30",
                      !customRange && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                    {customRange?.from ? (
                      customRange.to ? (
                        <>
                          {format(customRange.from, "dd MMM", { locale: dateLocale })} – {format(customRange.to, "dd MMM yyyy", { locale: dateLocale })}
                        </>
                      ) : (
                        format(customRange.from, "dd MMM yyyy", { locale: dateLocale })
                      )
                    ) : (
                      <span>{t("analytics.pickDate")}</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={customRange?.from}
                    selected={customRange}
                    onSelect={setCustomRange}
                    numberOfMonths={2}
                    captionLayout="dropdown"
                    locale={dateLocale}
                  />
                </PopoverContent>
              </Popover>
            )}

            {/* Group */}
            <Select
              value={selectedGroupId || "all"}
              onValueChange={(v) => setSelectedGroupId(v === "all" ? undefined : v)}
            >
              <SelectTrigger
                id="group-select"
                className="h-8 w-auto min-w-[110px] text-xs border-border bg-card rounded-lg px-3 shadow-none focus:ring-1 focus:ring-primary/30"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("analytics.allGroups")}</SelectItem>
                {groups.map((group) => (
                  <SelectItem key={group.id} value={group.id}>
                    {group.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => void handleExportExpensesCsv()}
              disabled={!identity?.id}
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("reports.exportExpensesCSV", "Expenses")}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={handleExportCSV}
              disabled={breakdown.length === 0}
            >
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={handleExportPDF}
              disabled={breakdown.length === 0}
            >
              <FileTextIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={handleRefresh}
              disabled={isRefreshing || isBalancesLoading}
              aria-label={t("balances.refresh", "Refresh")}
            >
              <RefreshCwIcon className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
              {t("balances.refresh", "Refresh")}
            </Button>
          </div>
          </div>
        </div>
        </ScrollReveal>

        {/* ──────────────────────────────────────────────────────────────
            LOADING (reports section)
        ────────────────────────────────────────────────────────────── */}
        {isReportsLoading && (
          <LoadingBeam text={t("analytics.loadingReports")} />
        )}

        {/* ──────────────────────────────────────────────────────────────
            MAIN TABBED CONTENT
        ────────────────────────────────────────────────────────────── */}
        {!isReportsLoading && (
          <>
            <div ref={chartsRef}>
              <Tabs
                variant="pill"
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as MergedTab)}
                className="gap-4"
              >
                <div className="flex w-full items-center justify-center px-1 sm:px-0">
                  <TabsList
                    className={cn(
                      "inline-flex h-auto w-full max-w-2xl flex-wrap justify-center gap-1 overflow-hidden rounded-xl border border-border bg-muted/40 p-1",
                      showSpenders
                        ? "grid grid-cols-2 max-sm:grid-cols-2 sm:grid sm:grid-cols-5"
                        : "grid max-w-lg grid-cols-2 sm:grid-cols-4"
                    )}
                  >
                    <TabsTrigger
                      value="charts"
                      className="min-h-9 gap-1.5 rounded-md px-2 text-xs focus-visible:ring-offset-0 sm:text-sm"
                    >
                      {t("reports.charts", "Charts")}
                    </TabsTrigger>
                    <TabsTrigger
                      value="breakdown"
                      className="min-h-9 gap-1.5 rounded-md px-2 text-xs focus-visible:ring-offset-0 sm:text-sm"
                    >
                      {t("reports.breakdown", "Breakdown")}
                    </TabsTrigger>
                    <TabsTrigger
                      value="balances"
                      className="min-h-9 gap-1.5 rounded-md px-2 text-xs focus-visible:ring-offset-0 sm:text-sm"
                    >
                      {t("balances.title", "Balances")}
                      {debts.length > 0 && (
                        <span className="ml-0.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                          {debts.length}
                        </span>
                      )}
                    </TabsTrigger>
                    {showSpenders && (
                      <TabsTrigger
                        value="spenders"
                        className="min-h-9 gap-1.5 rounded-md px-2 text-xs focus-visible:ring-offset-0 sm:text-sm"
                      >
                        {t("reports.topSpenders", "Top Spenders")}
                      </TabsTrigger>
                    )}
                    <TabsTrigger
                      value="games"
                      className="min-h-9 gap-1.5 rounded-md px-2 text-xs focus-visible:ring-offset-0 sm:text-sm"
                    >
                      {t("analytics.games", "Góc chơi")}
                    </TabsTrigger>
                  </TabsList>
                </div>

                {/* ─── Charts Tab ──────────────────────────────────── */}
                <TabsContent value="charts" className="space-y-4 mt-3 animate-fade-in">
                  <SpendingSummaryStats summary={summary} />

                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <Select value={chartType} onValueChange={(v) => setChartType(v as "pie" | "bar")}>
                      <SelectTrigger
                        id="chart-type"
                        className="h-8 w-full sm:w-auto sm:min-w-[120px] text-xs border-border bg-card rounded-lg shadow-none"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pie">{t("analytics.pieChart")}</SelectItem>
                        <SelectItem value="bar">{t("analytics.barChart")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex min-h-9 items-center gap-2">
                      <Label
                        htmlFor="show-comparison"
                        className="cursor-pointer whitespace-nowrap text-xs text-muted-foreground"
                      >
                        {t("reports.showComparison", "Compare")}
                      </Label>
                      <Switch
                        id="show-comparison"
                        checked={showComparison}
                        onCheckedChange={setShowComparison}
                      />
                    </div>
                  </div>

                  {showComparison && (
                    <ComparisonChart data={comparison} isLoading={comparisonLoading} />
                  )}

                  <InsightsPanel insights={insights} isLoading={insightsLoading} />

                  {breakdown.length === 0 ? (
                    <Card className="rounded-xl border border-border/60 shadow-none">
                      <CardContent className="py-16 text-center">
                        <div className="space-y-3 max-w-sm mx-auto">
                          <div className="flex justify-center">
                            <div className="h-14 w-14 rounded-xl bg-muted flex items-center justify-center">
                              <ActivityIcon className="h-6 w-6 text-muted-foreground" />
                            </div>
                          </div>
                          <p className="text-sm font-medium text-foreground">
                            {t("reports.noSpendingData", "No spending data")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("reports.noSpendingDataHint", "Try adjusting the time period or group filter")}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
                      <div data-chart className="w-full">
                        {chartType === "pie" ? (
                          <CategoryPieChart data={breakdown} />
                        ) : (
                          <BarChart
                            data={breakdown.map((item) => ({
                              label: item.category,
                              value: item.amount,
                            }))}
                            title={t("analytics.spendingByCategory")}
                          />
                        )}
                      </div>
                      <div data-chart className="w-full">
                        {trend.length === 0 ? (
                          <Card className="rounded-xl border border-border/60 shadow-none">
                            <CardContent className="py-16 text-center">
                              <div className="space-y-3 max-w-sm mx-auto">
                                <div className="flex justify-center">
                                  <div className="h-14 w-14 rounded-xl bg-muted flex items-center justify-center">
                                    <TrendingUpIcon className="h-6 w-6 text-muted-foreground" />
                                  </div>
                                </div>
                                <p className="text-sm font-medium text-foreground">
                                  {t("reports.noTrendData", "No trend data")}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {t("reports.noTrendDataHint", "Trend data appears after multiple periods of activity")}
                                </p>
                              </div>
                            </CardContent>
                          </Card>
                        ) : (
                          <SpendingTrendChart data={trend} />
                        )}
                      </div>
                    </div>
                  )}
                </TabsContent>

                {/* ─── Breakdown Tab ─────────────────────────────────── */}
                <TabsContent value="breakdown" className="space-y-4 mt-3 animate-fade-in">
                  <BudgetSection
                    actuals={breakdown.map((item) => ({
                      category: item.category,
                      amount: item.amount,
                    }))}
                  />
                  <CategoriesTemplatesSection />
                  {topCategories && topCategories.length === 0 && !topCategoriesLoading ? (
                    <Card className="rounded-xl border border-border/60 shadow-none">
                      <CardContent className="py-16 text-center">
                        <div className="space-y-3 max-w-sm mx-auto">
                          <div className="flex justify-center">
                            <div className="h-14 w-14 rounded-xl bg-muted flex items-center justify-center">
                              <ActivityIcon className="h-6 w-6 text-muted-foreground" />
                            </div>
                          </div>
                          <p className="text-sm font-medium text-foreground">
                            {t("reports.noBreakdownData", "No category data")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("reports.noBreakdownDataHint", "Try a different date range to see category breakdowns")}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ) : (
                    <CategoryBreakdownTable data={topCategories} isLoading={topCategoriesLoading} />
                  )}
                </TabsContent>

                {/* ─── Balances Tab ──────────────────────────────────── */}
                <TabsContent value="balances" className="space-y-4 mt-2 animate-fade-in">
                  {isBalancesLoading ? (
                    <LoadingBeam text={t("balances.loading")} />
                  ) : debtsError ? (
                    /* the banner above says it: an empty list here is not "debt-free" */
                    null
                  ) : debts.length === 0 ? (
                    /* empty / all settled – clean empty state */
                    <Card className="rounded-xl border border-border/60 shadow-none">
                      <CardContent className="py-20 text-center">
                        <div className="space-y-3 max-w-sm mx-auto">
                          <div className="flex justify-center">
                            <div className="size-10 rounded-lg bg-muted flex items-center justify-center">
                              <CheckCircle2Icon className="h-5 w-5 text-semantic-positive" />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <h3 className="text-lg font-medium tracking-tight">
                              {t("dashboard.debtFreeTitle", "You're debt-free")}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                              {t("dashboard.debtFreeDescription", "No one owes you and you don't owe anyone.")}
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ) : (
                    /* sub-tabs: You Owe / Owed to You */
                    <Tabs
                      variant="pill"
                      value={balancesSubTab}
                      onValueChange={(v) => setBalancesSubTab(v as "you-owe" | "owed-to-you")}
                      className="space-y-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex w-full items-center justify-center sm:w-auto sm:justify-start">
                          <TabsList className="grid h-auto w-full max-w-md grid-cols-2 gap-1 overflow-hidden rounded-xl border border-border bg-muted/40 p-1 sm:w-auto">
                            <TabsTrigger
                              value="you-owe"
                              className="min-h-9 gap-1.5 rounded-md px-2 text-xs focus-visible:ring-offset-0 sm:text-sm"
                            >
                              {t("balances.youOwe", "You Owe")}
                              {iOwe.length > 0 && (
                                <span className="ml-0.5 rounded-full bg-status-error-bg px-1.5 py-0.5 text-[10px] text-semantic-negative">
                                  {iOwe.length}
                                </span>
                              )}
                            </TabsTrigger>
                            <TabsTrigger
                              value="owed-to-you"
                              className="min-h-9 gap-1.5 rounded-md px-2 text-xs focus-visible:ring-offset-0 sm:text-sm"
                            >
                              {t("balances.owedToYou", "Owed to You")}
                              {owedToMe.length > 0 && (
                                <span className="ml-0.5 rounded-full bg-status-success-bg px-1.5 py-0.5 text-[10px] text-semantic-positive">
                                  {owedToMe.length}
                                </span>
                              )}
                            </TabsTrigger>
                          </TabsList>
                        </div>

                        {/* Sort selector */}
                        <Select
                          value={`${sortField}-${sortDirection}`}
                          onValueChange={(value) => {
                            const [field, dir] = value.split("-") as [SortField, SortDirection];
                            setSortField(field);
                            setSortDirection(dir);
                          }}
                        >
                          <SelectTrigger
                            className="w-full sm:w-[140px] h-8 text-xs border-border bg-card rounded-lg shadow-none"
                            aria-label={t("balances.sortBy", "Sort by")}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="amount-desc">
                              <div className="flex items-center gap-1.5">
                                {t("balances.amount", "Amount")}
                                <ArrowDownIcon className="h-3 w-3 text-muted-foreground" />
                              </div>
                            </SelectItem>
                            <SelectItem value="amount-asc">
                              <div className="flex items-center gap-1.5">
                                {t("balances.amount", "Amount")}
                                <ArrowUpIcon className="h-3 w-3 text-muted-foreground" />
                              </div>
                            </SelectItem>
                            <SelectItem value="name-asc">
                              <div className="flex items-center gap-1.5">
                                {t("balances.name", "Name")}
                                <ArrowUpIcon className="h-3 w-3 text-muted-foreground" />
                              </div>
                            </SelectItem>
                            <SelectItem value="name-desc">
                              <div className="flex items-center gap-1.5">
                                {t("balances.name", "Name")}
                                <ArrowDownIcon className="h-3 w-3 text-muted-foreground" />
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* You Owe sub-tab */}
                      <TabsContent value="you-owe" className="space-y-3 mt-0">
                        {iOwe.length > 0 ? (
                          <>
                            {/* Settle All banner */}
                            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/40 px-4 py-2.5">
                              <p className="text-sm text-foreground">
                                <span className="text-muted-foreground">{t("balances.youOweTotal", "You owe")}</span>{" "}
                                <span className="font-bold tabular-nums text-semantic-negative">
                                  {formatNumber(totalIOwe)} ₫
                                </span>{" "}
                                <span className="text-muted-foreground">
                                  {t("balances.toPeople", "to {{count}} people", { count: iOwe.length })}
                                </span>
                              </p>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSettleAllDialogOpen(true)}
                                className="h-8 shrink-0 gap-1.5 text-xs"
                                aria-label={t("balances.iPaidAll", "I paid all")}
                              >
                                <CheckCircle2Icon className="h-3.5 w-3.5" />
                                {t("balances.iPaidAll", "I paid all")}
                              </Button>
                            </div>
                            <SimplifiedDebts debts={iOwe} isLoading={isBalancesLoading} />
                          </>
                        ) : (
                          <Card className="rounded-xl border border-border/60 shadow-none">
                            <CardContent className="py-12 text-center">
                              <div className="space-y-2.5">
                                <div className="flex justify-center">
                                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-status-success-bg">
                                    <CheckCircle2Icon className="h-5.5 w-5.5 text-semantic-positive" />
                                  </div>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  {t("balances.youDontOweAnyone", "You don't owe anyone")}
                                </p>
                              </div>
                            </CardContent>
                          </Card>
                        )}
                      </TabsContent>

                      {/* Owed to You sub-tab */}
                      <TabsContent value="owed-to-you" className="space-y-3 mt-0">
                        {owedToMe.length > 0 ? (
                          <>
                            <div className="flex items-center justify-between px-1 mb-2">
                              <p className="text-sm text-muted-foreground">
                                {t("balances.owedToYouCount", "{{count}} people owe you", { count: owedToMe.length })}
                              </p>
                              {userIsAdmin && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setAdminSettleOpen(true)}
                                  className="h-8 shrink-0 gap-1.5 text-xs"
                                  aria-label={t("balances.settleAll", "Settle All")}
                                >
                                  <CheckCircle2Icon className="h-3.5 w-3.5" />
                                  {t("balances.settleAll", "Settle All")}
                                </Button>
                              )}
                            </div>
                            <SimplifiedDebts debts={owedToMe} isLoading={isBalancesLoading} />
                          </>
                        ) : (
                          <Card className="rounded-xl border border-border/60 shadow-none">
                            <CardContent className="py-12 text-center">
                              <div className="space-y-2.5">
                                <div className="flex justify-center">
                                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-status-success-bg">
                                    <CheckCircle2Icon className="h-5.5 w-5.5 text-semantic-positive" />
                                  </div>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  {t("balances.noOneOwesYou", "No one owes you")}
                                </p>
                              </div>
                            </CardContent>
                          </Card>
                        )}
                      </TabsContent>
                    </Tabs>
                  )}
                </TabsContent>

                {/* ─── Top Spenders Tab (group-gated) ────────────────── */}
                {showSpenders && (
                  <TabsContent value="spenders" className="mt-2 animate-fade-in">
                    <TopSpenders data={topSpenders} isLoading={topSpendersLoading} />
                  </TabsContent>
                )}

                {/* ─── Games Tab ─────────────────────────────────────── */}
                <TabsContent value="games" className="mt-3 animate-fade-in">
                  <Suspense fallback={<LoadingBeam />}>
                    <PondGamesPanel />
                  </Suspense>
                </TabsContent>
              </Tabs>
            </div>
          </>
        )}

        {/* ──────────────────────────────────────────────────────────────
            SETTLE ALL DIALOG
        ────────────────────────────────────────────────────────────── */}
        <AlertDialog open={settleAllDialogOpen} onOpenChange={setSettleAllDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("balances.payAllTitle", "Paid everyone?")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("balances.payAllDescription", "Mark {{amount}} ₫ to {{count}} people as paid? Each of them gets one notification.", {
                  count: iOwe.length,
                  amount: formatNumber(totalIOwe),
                })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isSettling}>
                {t("common.cancel", "Cancel")}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleSettleAll}
                disabled={isSettling}
                className="bg-primary text-primary-foreground"
              >
                {isSettling ? (
                  <>
                    <RefreshCwIcon className="h-4 w-4 mr-2 animate-spin" />
                    {t("balances.settling", "Settling...")}
                  </>
                ) : (
                  t("balances.iPaidAll", "I paid all")
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {userIsAdmin && identity?.id && (
          <AdminSettleAllDialog
            open={adminSettleOpen}
            onOpenChange={setAdminSettleOpen}
            viewerId={identity.id}
            personIds={owedToMe.flatMap((debt) => debt.counterparty_id ?? [])}
            description={t("balances.settleAllOwedDescription", {
              count: owedToMe.length,
              defaultValue: "Mark everything between you and the {{count}} people who owe you as paid? Each of them gets one notification. You can undo for 10 seconds.",
            })}
            onSettled={() => {
              refetch();
              refetchBalance();
            }}
          />
        )}
        </StaggerChildren>
      </PageContent>
    </PageContainer>
  );
};
