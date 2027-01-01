import { BrandScene } from "@/components/brand/brand-scene";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import { useGetIdentity, useOne } from "@refinedev/core";
import { AnimatePresence } from "framer-motion";
import { BulkDeleteDialog } from "@/components/bulk-operations/BulkDeleteDialog";
import { DebtBreakdownHeader } from "@/components/debts/debt-breakdown-header";
import { DebtFilterTabs } from "@/components/debts/debt-filter-tabs";
import {
  BALANCE_TABLE_GLASS_PANEL,
  BALANCE_TABLE_GLASS_PANEL_BODY,
} from "@/components/dashboard/balance/balance-table-surface";
import { DebtMonthGroup } from "@/components/debts/debt-month-group";
import { BreakdownExpenseRow } from "@/components/debts/breakdown-expense-row";
import { SettlementCelebration } from "@/components/share/SettlementCelebration";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  CheckCircle2Icon,
  Trash2Icon,
} from "@/components/ui/icons";
import { PageContainer } from "@/components/ui/page-container";
import { Button } from "@/components/ui/button";
import { FloatingBar } from "@/components/ui/floating-stack";
import { Card, CardContent } from "@/components/ui/card";
import { LoadingBeam } from "@/components/ui/loading-beam";
import { useDebtSummary } from "@/hooks/balance/use-debt-summary";
import { useDebtPaymentPayee } from "@/hooks/payment/use-debt-payment-payee";
import { useDeleteSplits } from "@/hooks/use-delete-splits";
import { useContributingExpenses } from "@/hooks/use-contributing-expenses";
import { useHaptics } from "@/hooks/use-haptics";
import { useTrackOnce } from "@/hooks/use-track-once";
import { useDebtReminder } from "@/hooks/balance/use-debt-reminder";
import { usePaymentClaims } from "@/hooks/balance/use-payment-claims";
import { openClaim, openReportPaid } from "@/components/debts/claims/claim-events";
import { useSettleSplits } from "@/hooks/balance/use-settle-splits";
import { formatCurrency } from "@/lib/locale-utils";
import { trackEvent } from "@/lib/analytics/track";
import { journeyTracking } from "@/lib/journey-tracking";
import { getPageSource } from "@/lib/journey-tracking/page-source";
import { isAdmin } from "@/lib/rbac";
import { Profile } from "@/modules/profile/types";
import { useTranslation } from "react-i18next";
import type { DebtFilterTab } from "@/components/debts/debt-filter-tabs";
import { PUBLIC_PROFILE_COLUMNS } from "@/modules/profile/constants";

function getMonthKey(dateStr: string): string {
  const date = new Date(dateStr);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export const PersonDebtBreakdown = () => {
  const { userId } = useParams<{ userId: string }>();
  const { t } = useTranslation();
  const { tap, success, warning } = useHaptics();

  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [selectedSplitIds, setSelectedSplitIds] = useState<Set<string>>(new Set());
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DebtFilterTab>("unsettled");
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const [celebrationAmount, setCelebrationAmount] = useState(0);

  useEffect(() => {
    isAdmin().then(setUserIsAdmin);
  }, []);

  useEffect(() => {
    if (!userId) return;
    journeyTracking.trackEvent({
      event_name: "debt_detail_opened",
      event_category: "debt",
      page_path: window.location.pathname,
      flow_name: "debt-settle",
      step_name: "detail",
      properties: { counterparty_user_id: userId, source: getPageSource() },
    });
  }, [userId]);

  const { data: identity } = useGetIdentity<Profile>();

  const { query: counterpartyQuery } = useOne<Profile>({
    resource: "profiles",
    id: userId!,
    meta: { select: PUBLIC_PROFILE_COLUMNS },
  });
  const counterparty = counterpartyQuery.data;
  const isLoadingProfile = counterpartyQuery.isLoading;

  const {
    expenses,
    isLoading: isLoadingExpenses,
    error: expensesError,
    refetch,
  } = useContributingExpenses(userId!);

  const { summary, isLoading: isLoadingSummary } = useDebtSummary(
    expenses,
    isLoadingExpenses,
    userId!,
    counterparty?.data?.full_name || "",
    counterparty?.data?.avatar_url
  );

  const debtPaymentPayee = useDebtPaymentPayee(
    userId,
    counterparty?.data?.full_name,
    expenses,
    summary?.total_i_owe ?? 0,
  );

  const { settle, isSettling } = useSettleSplits();
  const { deleteSplits, isDeleting } = useDeleteSplits();
  const { remind, isReminding } = useDebtReminder();
  const { waitingBySplit, claimsWith, nudge } = usePaymentClaims();
  const claims = claimsWith(userId!);

  const selectableExpenses = useMemo(() => {
    return expenses.filter(
      (expense) =>
        !expense.is_settled &&
        !waitingBySplit[expense.id] &&
        expense.my_share > 0 &&
        (userIsAdmin || expense.direction === "i_owe")
    );
  }, [expenses, userIsAdmin, waitingBySplit]);

  const selectableIds = useMemo(
    () => new Set(selectableExpenses.map((expense) => expense.id)),
    [selectableExpenses],
  );

  const tabCounts = useMemo(() => {
    const settledCount = expenses.filter((expense) => expense.is_settled).length;

    return {
      all: expenses.length,
      unsettled: expenses.length - settledCount,
      settled: settledCount,
    };
  }, [expenses]);

  const monthGroups = useMemo(() => {
    const grouped = new Map<
      string,
      {
        unsettled: typeof expenses;
        settled: typeof expenses;
        openNetAmount: number;
        settledNetAmount: number;
        settledTotal: number;
      }
    >();

    for (const expense of expenses) {
      const key = getMonthKey(expense.expense_date);
      const signedAmount =
        expense.direction === "they_owe" ? expense.my_share : -expense.my_share;

      if (!grouped.has(key)) {
        grouped.set(key, {
          unsettled: [],
          settled: [],
          openNetAmount: 0,
          settledNetAmount: 0,
          settledTotal: 0,
        });
      }

      const group = grouped.get(key)!;

      if (expense.is_settled) {
        group.settled.push(expense);
        group.settledTotal += expense.my_share;
        group.settledNetAmount += signedAmount;
      } else {
        group.unsettled.push(expense);
        group.openNetAmount += signedAmount;
      }
    }

    return [...grouped.entries()]
      .sort(([leftKey], [rightKey]) => rightKey.localeCompare(leftKey))
      .map(([key, value]) => ({
        key,
        unsettled: value.unsettled,
        settled: value.settled,
        openNetAmount: value.openNetAmount,
        settledNetAmount: value.settledNetAmount,
        allNetAmount: value.openNetAmount + value.settledNetAmount,
        settledTotal: value.settledTotal,
      }));
  }, [expenses]);

  const filteredMonthGroups = useMemo(() => {
    if (activeTab === "all") {
      return monthGroups.map((group) => ({
        ...group,
        displayNetAmount: group.allNetAmount,
      }));
    }

    if (activeTab === "unsettled") {
      return monthGroups.reduce<((typeof monthGroups)[number] & { displayNetAmount: number })[]>((acc, group) => {
        if (group.unsettled.length > 0) {
          acc.push({
            ...group,
            displayNetAmount: group.openNetAmount,
          });
        }
        return acc;
      }, []);
    }

    return monthGroups.reduce<((typeof monthGroups)[number] & { displayNetAmount: number })[]>((acc, group) => {
      if (group.settled.length > 0) {
        acc.push({
          ...group,
          unsettled: [] as typeof group.unsettled,
          displayNetAmount: group.settledNetAmount,
        });
      }
      return acc;
    }, []);
  }, [monthGroups, activeTab]);

  const selectedAmount = useMemo(() => {
    return expenses
      .filter((expense) => selectedSplitIds.has(expense.id))
      .reduce((sum, expense) => sum + expense.my_share, 0);
  }, [expenses, selectedSplitIds]);

  const selectionIsMine = useMemo(
    () => expenses.every((expense) => !selectedSplitIds.has(expense.id) || expense.direction === "i_owe"),
    [expenses, selectedSplitIds],
  );

  const selectedNetEffect = useMemo(() => {
    return expenses
      .filter((expense) => selectedSplitIds.has(expense.id))
      .reduce((sum, expense) => {
        return sum + (expense.direction === "they_owe" ? expense.my_share : -expense.my_share);
      }, 0);
  }, [expenses, selectedSplitIds]);

  const handleSelectChange = useCallback((splitId: string, checked: boolean) => {
    setSelectedSplitIds((previous) => {
      const next = new Set(previous);

      if (checked) {
        next.add(splitId);
      } else {
        next.delete(splitId);
      }

      return next;
    });
  }, []);

  const creditorName = counterparty?.data?.full_name ?? "";

  const celebrate = useCallback(
    (amount: number) => {
      success();
      if (amount <= 0) return;
      setCelebrationAmount(amount);
      setCelebrationOpen(true);
    },
    [success],
  );

  /** Opens the slip: the debt only goes down once they confirm. */
  const reportPaid = useCallback(
    (splitIds?: string[]) => {
      if (!userId) return;
      openReportPaid({
        creditorId: userId,
        creditorName,
        splitIds,
        currency: summary?.currency,
        offset: !splitIds,
        onSent: () => setSelectedSplitIds(new Set()),
      });
    },
    [userId, creditorName, summary?.currency],
  );
  const handleMarkPaid = useCallback(() => reportPaid(), [reportPaid]);

  /** Admins only: everything between the two of us is closed in one action. */
  const handleSettleAll = useCallback(async () => {
    // Items waiting for a confirmation are closed too
    const open = expenses.filter((expense) => !expense.is_settled && expense.my_share > 0);
    if (open.length === 0) return;
    journeyTracking.trackEvent({
      event_name: "debt_settle_button_clicked",
      event_category: "debt",
      page_path: window.location.pathname,
      flow_name: "debt-settle",
      step_name: "settle-all",
      properties: { counterparty_user_id: userId, selected_count: open.length },
    });
    const amount = summary?.net_amount ?? 0;
    const result = await settle(open.map((expense) => expense.id), refetch);
    if (result.success) {
      celebrate(amount);
      setSelectedSplitIds(new Set());
    }
  }, [expenses, settle, refetch, celebrate, userId, summary?.net_amount]);

  const handleSettle = useCallback(async () => {
    journeyTracking.trackEvent({
      event_name: "debt_settle_button_clicked",
      event_category: "debt",
      page_path: window.location.pathname,
      flow_name: "debt-settle",
      step_name: "settle-selected",
      properties: {
        counterparty_user_id: userId,
        selected_count: selectedSplitIds.size,
      },
    });
    if (!userId) return;
    const selected = expenses.reduce<string[]>((ids, expense) => (selectedSplitIds.has(expense.id) ? [...ids, expense.id] : ids), []);
    if (selectionIsMine) {
      reportPaid(selected);
      return;
    }
    // Only admins can select the other side's items: they settle without a confirmation
    const settled = await settle(selected, refetch);
    if (settled.success) {
      celebrate(selectedAmount);
      setSelectedSplitIds(new Set());
    }
  }, [expenses, selectedSplitIds, selectedAmount, settle, reportPaid, refetch, celebrate, userId, selectionIsMine]);

  const handleDelete = useCallback(async () => {
    const result = await deleteSplits(Array.from(selectedSplitIds));

    if (result.success) {
      setSelectedSplitIds(new Set());
      setDeleteDialogOpen(false);
      refetch();
    }
  }, [selectedSplitIds, deleteSplits, refetch]);

  const participants = useMemo(() => {
    if (!counterparty?.data || !identity) {
      return undefined;
    }

    return [
      {
        name: counterparty.data.full_name,
        avatarUrl: counterparty.data.avatar_url,
      },
      {
        name: identity.full_name || t("debts.you", "You"),
        avatarUrl: identity.avatar_url,
      },
    ];
  }, [counterparty?.data, identity, t]);

  const hasSelection = selectedSplitIds.size > 0;
  const isLoading = isLoadingProfile || isLoadingExpenses || isLoadingSummary;

  useTrackOnce({
    subject: identity?.id && userId,
    ready: !isLoading,
    build: (loadMs) => {
      if (expensesError || !counterparty?.data || !summary) {
        return {
          eventName: "data_load_failed",
          flowName: "debt-view",
          stepName: "detail",
          properties: { resource: "debt_detail", load_ms: loadMs },
        };
      }
      return {
        eventName: "debt_detail_viewed",
        counterpartyUserId: userId,
        flowName: "debt-view",
        stepName: "detail",
        properties: {
          direction: summary.net_amount === 0 ? "even" : summary.i_owe_them ? "i_owe" : "they_owe",
          source: getPageSource(),
          open_count: tabCounts.unsettled,
          settled_count: tabCounts.settled,
          load_ms: loadMs,
        },
      };
    },
  });

  const handleTabChange = useCallback((tab: DebtFilterTab) => {
    trackEvent({
      eventName: "debt_filter_changed",
      flowName: "debt-view",
      stepName: "detail",
      properties: { filter: tab },
    });
    setActiveTab(tab);
  }, []);

  const shareVersionSource = useMemo(() => {
    const candidates = expenses.reduce<string[]>((acc, expense) => {
      if (expense.settled_at) acc.push(expense.settled_at);
      if (expense.expense_date) acc.push(expense.expense_date);
      return acc;
    }, []);

    return candidates.sort().pop() ?? null;
  }, [expenses]);

  if (isLoading) {
    return (
      <PageContainer padding="none" variant="narrow">
        <LoadingBeam text={t("debts.loading", "Đang tải chi tiết…")} />
      </PageContainer>
    );
  }

  // Without its expenses this page would claim that nothing is owed
  const loadFailed = !!expensesError && expenses.length === 0;
  if (loadFailed || !counterparty?.data || !summary) {
    return (
      <PageContainer padding="none" variant="narrow">
        <Card className="rounded-xl border-border/60 shadow-none">
          <CardContent className="p-8">
            <Empty>
              <EmptyHeader>
                <EmptyMedia>
                  <BrandScene name="lost" />
                </EmptyMedia>
                <EmptyTitle>
                  {loadFailed
                    ? t("dashboard.errorLoadingDebts", "Failed to load debts. Please try again.")
                    : t("debts.personNotFound", "Person not found")}
                </EmptyTitle>
                {!loadFailed && (
                  <EmptyDescription>
                    {t(
                      "debts.personNotFoundDescription",
                      "Unable to load debt information"
                    )}
                  </EmptyDescription>
                )}
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer padding="none" variant="narrow" spacing="compact" className="pb-28">
      <section
        className={BALANCE_TABLE_GLASS_PANEL}
        aria-label={t("debts.debtsSummary", "Debts Summary")}
      >
        <DebtBreakdownHeader
          counterpartyName={counterparty.data.full_name}
          counterpartyAvatarUrl={counterparty.data.avatar_url}
          netAmount={summary.net_amount}
          iOweThem={summary.i_owe_them}
          currency={summary.currency}
          totalIOwe={summary.total_i_owe}
          totalTheyOwe={summary.total_they_owe}
          counterpartyId={userId!}
          onPaymentComplete={refetch}
          onMarkPaid={handleMarkPaid}
          claims={claims}
          onViewClaim={(claim) => openClaim(claim.id)}
          onNudge={nudge}
          onAnswerClaim={(claim) => openClaim(claim.id)}
          allWaiting={summary.i_owe_them && !expenses.some((e) => e.direction === "i_owe" && !e.is_settled && !waitingBySplit[e.id])}
          onSettleAll={userIsAdmin ? handleSettleAll : undefined}
          isSettlingAll={isSettling}
          onRemind={() => void remind(userId!, counterparty.data.full_name)}
          isReminding={isReminding}
          shareVersionSource={shareVersionSource}
          paymentPayeeId={debtPaymentPayee?.payeeId}
          paymentPayeeName={debtPaymentPayee?.payeeName}
          allowSepay={debtPaymentPayee?.allowSepay}
        />

        <div className="flex justify-center border-b border-border/60 px-3 py-2.5 sm:px-4">
          <DebtFilterTabs
            activeTab={activeTab}
            onTabChange={handleTabChange}
            counts={tabCounts}
          />
        </div>

        <div className={BALANCE_TABLE_GLASS_PANEL_BODY}>
          {filteredMonthGroups.length === 0 ? (
            <div className="py-16">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia>
                  <BrandScene name="paid" />
                </EmptyMedia>
                  <EmptyTitle>
                    {activeTab === "settled"
                      ? t("debts.noSettledExpenses", "No settled expenses")
                      : t("debts.allClear", "All clear!")}
                  </EmptyTitle>
                  <EmptyDescription>
                    {t(
                      "debts.noExpensesInFilter",
                      "No expenses to show in this filter."
                    )}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredMonthGroups.map((group) => (
                <DebtMonthGroup
                  key={group.key}
                  monthKey={group.key}
                  netAmount={group.displayNetAmount}
                  currency={summary.currency}
                  settledCount={group.settled.length}
                  settledTotal={group.settledTotal}
                  participants={participants}
                  defaultSettledExpanded={activeTab === "settled"}
                  settledChildren={group.settled.map((expense) => (
                    <BreakdownExpenseRow
                      key={expense.id}
                      id={expense.expense_id}
                      splitId={expense.id}
                      description={expense.description}
                      amount={expense.amount}
                      currency={expense.currency}
                      expenseDate={expense.expense_date}
                      groupName={expense.group_name}
                      category={expense.category}
                      myShare={expense.my_share}
                      settledAmount={expense.settled_amount}
                      direction={expense.direction}
                      paidByName={
                        expense.direction === "i_owe"
                          ? counterparty.data.full_name
                          : t("debts.you", "You")
                      }
                      status={expense.status}
                      isSettled={expense.is_settled}
                      settledAt={expense.settled_at}
                      isSelected={false}
                      onSelectChange={handleSelectChange}
                    />
                  ))}
                >
                  {group.unsettled.map((expense) => (
                    <BreakdownExpenseRow
                      key={expense.id}
                      id={expense.expense_id}
                      splitId={expense.id}
                      description={expense.description}
                      amount={expense.amount}
                      currency={expense.currency}
                      expenseDate={expense.expense_date}
                      groupName={expense.group_name}
                      category={expense.category}
                      myShare={expense.my_share}
                      settledAmount={expense.settled_amount}
                      direction={expense.direction}
                      paidByName={
                        expense.direction === "i_owe"
                          ? counterparty.data.full_name
                          : t("debts.you", "You")
                      }
                      status={expense.status}
                      isSettled={expense.is_settled}
                      isSelected={selectedSplitIds.has(expense.id)}
                      isSelectable={selectableIds.has(expense.id)}
                      waitingAmount={waitingBySplit[expense.id]}
                      onSelectChange={handleSelectChange}
                    />
                  ))}
                </DebtMonthGroup>
              ))}
            </div>
          )}
        </div>
      </section>

      <AnimatePresence>
        {hasSelection && (
          <FloatingBar className="justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-medium uppercase tracking-[0.18em] opacity-55">
                {t("debts.selectedCount", "{{count}} selected", {
                  count: selectedSplitIds.size,
                })}
              </span>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-sm font-extrabold tabular-nums">
                  {formatCurrency(selectedAmount, summary.currency)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {selectedNetEffect >= 0 ? "+" : "−"}
                  {formatCurrency(Math.abs(selectedNetEffect), summary.currency)}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  tap();
                  setSelectedSplitIds(new Set());
                }}
              >
                {t("common.cancel", "Cancel")}
              </Button>

              {userIsAdmin && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    warning();
                    setDeleteDialogOpen(true);
                  }}
                  disabled={isDeleting}
                >
                  <Trash2Icon className="h-4 w-4" />
                  {t("common.delete", "Delete")}
                </Button>
              )}

              <Button
                size="sm"
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={handleSettle}
                disabled={isSettling}
              >
                <CheckCircle2Icon className="h-4 w-4" />
                {isSettling
                  ? t("debts.markingPaid", "Saving…")
                  : selectionIsMine
                    ? t("debts.iPaid", "I paid")
                    : t("debts.settle", "Settle")}
              </Button>
            </div>
          </FloatingBar>
        )}
      </AnimatePresence>

      <BulkDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDelete}
        selectedCount={selectedSplitIds.size}
        isLoading={isDeleting}
      />

      <SettlementCelebration
        open={celebrationOpen}
        onClose={() => setCelebrationOpen(false)}
        debtorName={counterparty?.data?.full_name ?? ""}
        amount={celebrationAmount}
        currency={summary?.currency}
      />

    </PageContainer>
  );
};
