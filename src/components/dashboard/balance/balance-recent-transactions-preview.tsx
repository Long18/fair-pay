import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";

import { useHaptics } from "@/hooks/use-haptics";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRightIcon } from "@/components/ui/icons";
import { CategoryIcon } from "@/modules/expenses/components/category-icon";
import { trackEvent } from "@/lib/analytics/track";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/locale-utils";
import { formatCompactAmount, formatExpenseDay } from "@/lib/debt-row-format";
import { getOweStatusColors } from "@/lib/status-colors";
import { BALANCE_EXPAND_INSET_CARD } from "./balance-table-surface";
import { SkeletonCrossFade } from "@/lib/motion";

/** Enough to explain most balances in one tap; the rest is on the person page. */
const MAX_VISIBLE_EXPENSES = 5;

type PreviewExpense = {
  split_id: string;
  expense_id: string;
  description: string;
  amount: number;
  currency: string;
  expense_date: string;
  category?: string | null;
  my_share: number;
  settled_amount: number;
  direction: "i_owe" | "they_owe";
  status: "paid" | "unpaid" | "partial";
  is_settled: boolean;
};

interface BalanceRecentTransactionsPreviewProps {
  expenses: PreviewExpense[];
  counterpartyName: string;
  isLoading?: boolean;
  onViewDetails?: () => void;
  className?: string;
}

export function BalanceRecentTransactionsPreview({
  expenses,
  counterpartyName,
  isLoading = false,
  onViewDetails,
  className,
}: BalanceRecentTransactionsPreviewProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { tap } = useHaptics();

  const openExpense = (expenseId: string) => {
    tap();
    trackEvent({
      eventName: "debt_expense_clicked",
      expenseId,
      flowName: "debt-view",
      stepName: "expense",
      properties: { source: "balance_preview" },
    });
    navigate(`/expenses/show/${expenseId}`, { state: { from: pathname } });
  };

  const unpaidCount = expenses.filter((expense) => !expense.is_settled).length;

  const breakdownFooter = onViewDetails ? (
    <div className="relative min-h-9 shrink-0">
      <Button
        variant="ghost"
        size="sm"
        type="button"
        disabled={isLoading}
        aria-busy={isLoading}
        className={cn(
          "h-9 w-full justify-between rounded-lg border border-border bg-background px-3 text-sm font-medium",
          isLoading && "pointer-events-none border-transparent bg-transparent shadow-none"
        )}
        onClick={onViewDetails}
      >
        <span className={cn(isLoading && "invisible")}>
          {unpaidCount > MAX_VISIBLE_EXPENSES
            ? t("dashboard.viewAllUnpaid", {
                defaultValue: "View all {{count}} unpaid expenses",
                count: unpaidCount,
              })
            : t("dashboard.viewFullBreakdown", "View full breakdown")}
        </span>
        <ArrowRightIcon className={cn("h-4 w-4", isLoading && "invisible")} />
      </Button>
      {isLoading ? (
        <Skeleton
          className="pointer-events-none absolute inset-0 h-9 w-full rounded-lg"
          aria-hidden
        />
      ) : null}
    </div>
  ) : null;

  const minHeightClass = onViewDetails ? "min-h-[216px]" : "min-h-[168px]";

  const loadingSkeleton = (
    <div className={cn("space-y-3", minHeightClass)}>
      <Skeleton className="h-3 w-36" />
      <div className={cn(BALANCE_EXPAND_INSET_CARD, "p-3")}>
        <div className="flex items-start gap-3">
          <Skeleton className="size-8 shrink-0 rounded-md" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="space-y-2 text-right">
            <Skeleton className="ml-auto h-3 w-14" />
            <Skeleton className="ml-auto h-5 w-20" />
          </div>
        </div>
      </div>
      {breakdownFooter}
    </div>
  );

  const emptyContent = (
      <div className="min-h-[120px] space-y-3">
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {t("dashboard.recentWithUser", {
            defaultValue: "Recent with {{name}}",
            name: counterpartyName,
          })}
        </div>
        <div
          className={cn(
            BALANCE_EXPAND_INSET_CARD,
            "border-dashed px-4 py-5 text-sm text-muted-foreground"
          )}
        >
          {t("dashboard.noContributingExpenses", "No expenses found")}
        </div>
        {onViewDetails ? (
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-fit gap-1.5 rounded-md border-border/60 bg-transparent px-3 text-xs font-medium text-muted-foreground shadow-none hover:bg-background/50 hover:text-foreground"
            onClick={onViewDetails}
          >
            <span>{t("dashboard.viewFullBreakdown", "View full breakdown")}</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </div>
  );

  const openExpenses = expenses.filter((expense) => !expense.is_settled);
  const settledExpenses = expenses.filter((expense) => expense.is_settled);
  const settledTotal = settledExpenses.reduce((sum, expense) => sum + expense.my_share, 0);

  const filledContent = expenses.length > 0 ? (
    <div className="space-y-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {t("dashboard.unpaidWithUser", {
          defaultValue: "{{count}} unpaid expenses",
          count: openExpenses.length,
        })}
      </div>

      <div className="space-y-1.5">
        {openExpenses.length > 0 && (
          <div className={cn(BALANCE_EXPAND_INSET_CARD, "divide-y divide-border/30")}>
            {openExpenses.slice(0, MAX_VISIBLE_EXPENSES).map((expense) => {
              const iOwe = expense.direction === "i_owe";
              return (
                <button
                  type="button"
                  key={expense.split_id}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  onClick={() => openExpense(expense.expense_id)}
                >
                  <CategoryIcon category={expense.category} size="sm" className="shrink-0" />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {expense.description}
                    </p>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                      {formatExpenseDay(expense.expense_date, i18n.language)}
                      {" · "}
                      {t("debts.expenseTotal", "total {{amount}}", {
                        amount: formatCompactAmount(expense.amount, expense.currency),
                      })}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={cn(
                        "block text-sm font-semibold tabular-nums",
                        getOweStatusColors(iOwe ? "owe" : "owed").text
                      )}
                    >
                      {iOwe ? "-" : "+"}
                      {formatCurrency(expense.my_share, expense.currency)}
                    </span>
                    {expense.status === "partial" ? (
                      <span className="mt-0.5 block text-[11px] tabular-nums text-muted-foreground">
                        {t("debts.partlyPaid", "{{amount}} paid", {
                          amount: formatCompactAmount(expense.settled_amount, expense.currency),
                        })}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {settledExpenses.length > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/30 bg-status-success-bg/25 px-3 py-2 text-xs text-muted-foreground">
            <span>
              {t("dashboard.settledTransactionsSummary", {
                defaultValue: "{{count}} settled transactions",
                count: settledExpenses.length,
              })}
            </span>
            <span className="font-medium tabular-nums text-status-success-foreground">
              {formatCurrency(settledTotal, settledExpenses[0]!.currency)}
            </span>
          </div>
        )}
      </div>

      {breakdownFooter}
    </div>
  ) : null;

  const resolvedContent = isLoading
    ? <div className={cn("space-y-3", minHeightClass)} aria-hidden />
    : expenses.length === 0
      ? emptyContent
      : filledContent;

  return (
    <SkeletonCrossFade
      showSkeleton={isLoading}
      skeleton={loadingSkeleton}
      className={className}
    >
      {resolvedContent}
    </SkeletonCrossFade>
  );
}
