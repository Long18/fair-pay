import { BrandScene } from "@/components/brand/brand-scene";
import { useMemo, useState } from "react";
import { addMonths, format, parse } from "date-fns";
import { gooeyToast as toast } from "goey-toast";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "@/components/ui/icons";
import { PageContainer } from "@/components/ui/page-container";
import { PageContent } from "@/components/ui/page-content";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useHaptics } from "@/hooks/use-haptics";
import { dateUtils } from "@/lib/date-utils";
import { journeyTracking } from "@/lib/journey-tracking";
import { formatCurrency } from "@/lib/locale-utils";
import { getOweStatusColors } from "@/lib/status-colors";
import { cn } from "@/lib/utils";
import { EntryDialog } from "../components/entry-dialog";
import { usePersonalLedger } from "../hooks/use-personal-ledger";
import { summarizeLedger, type LedgerSummary } from "../summary";
import type { PersonalEntry, PersonalEntryInput } from "../types";

const MONTH = "yyyy-MM";
const EMPTY_MONTH: LedgerSummary = { currency: "VND", income: 0, spent: 0, shared: 0, left: 0 };

interface LedgerRow {
  id: string;
  title: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  isIncome: boolean;
  /** Missing on a share of a shared expense, which is edited on that expense */
  entry?: PersonalEntry;
}

export function PersonalLedgerPage() {
  const { t } = useTranslation();
  const { tap, success } = useHaptics();
  const [yearMonth, setYearMonth] = useState(() => format(new Date(), MONTH));
  const [editing, setEditing] = useState<PersonalEntry | "new" | null>(null);
  const { entries, shares, isLoading, isError, addEntry, updateEntry, deleteEntry } = usePersonalLedger(yearMonth);

  const month = parse(yearMonth, MONTH, new Date());
  const isCurrentMonth = yearMonth === format(new Date(), MONTH);
  const summaries = useMemo(() => summarizeLedger(entries, shares), [entries, shares]);
  const shown = summaries.length > 0 ? summaries : [EMPTY_MONTH];

  const categoryLabel = (category: string) => t(`personalLedger.categories.${category}`, category);

  const rows: LedgerRow[] = [
    ...entries.map((entry) => ({
      id: entry.id,
      title: entry.note || categoryLabel(entry.category),
      category: categoryLabel(entry.category),
      amount: entry.amount,
      currency: entry.currency,
      date: entry.entry_date,
      isIncome: entry.kind === "income",
      entry,
    })),
    ...shares.map((share) => ({
      id: share.id,
      title: share.description,
      category: t("personalLedger.sharedShare", "Shared expense"),
      amount: share.amount,
      currency: share.currency,
      date: share.entry_date,
      isIncome: false,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const changeMonth = (step: number) => {
    tap();
    setYearMonth(format(addMonths(month, step), MONTH));
  };

  const run = async (action: Promise<unknown>) => {
    try {
      await action;
      success();
      setEditing(null);
      return true;
    } catch {
      toast.error(t("personalLedger.saveFailed", "Could not save. Try again."));
      return false;
    }
  };

  const handleSave = async (input: PersonalEntryInput) => {
    if (editing && editing !== "new") {
      await run(updateEntry.mutateAsync({ id: editing.id, ...input }));
      return;
    }
    if (await run(addEntry.mutateAsync(input))) {
      journeyTracking.trackEvent({
        event_name: "personal_entry_created",
        event_category: "expense",
        page_path: window.location.pathname,
        flow_name: "personal-ledger",
        step_name: "add",
        properties: { kind: input.kind },
      });
    }
  };

  return (
    <PageContainer variant="default">
      <PageHeader
        title={t("personalLedger.title", "My money")}
        description={t("personalLedger.subtitle", "Money in and out, plus your share of shared expenses. Only you can see this.")}
        action={
          <Button className="min-h-11" onClick={() => { tap(); setEditing("new"); }}>
            <PlusIcon className="h-4 w-4" />
            {t("personalLedger.addEntry", "Add entry")}
          </Button>
        }
      />
      <PageContent>
        <div className="mt-4 flex items-center justify-between">
          <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={t("personalLedger.previousMonth", "Previous month")} onClick={() => changeMonth(-1)}>
            <ChevronLeftIcon className="h-5 w-5" />
          </Button>
          <p className="font-semibold tabular-nums">{format(month, "MM/yyyy")}</p>
          <Button variant="ghost" size="icon" className="h-11 w-11" disabled={isCurrentMonth} aria-label={t("personalLedger.nextMonth", "Next month")} onClick={() => changeMonth(1)}>
            <ChevronRightIcon className="h-5 w-5" />
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : isError ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("personalLedger.loadFailed", "Could not load this month. Try again later.")}
          </p>
        ) : (
          <>
            {shown.map((summary) => (
              <Card key={summary.currency} className="rounded-xl border border-border/60 shadow-none">
                <CardContent className="space-y-4 p-4 sm:p-6">
                  <div>
                    <p className="text-sm text-muted-foreground">{t("personalLedger.left", "Left this month")}</p>
                    <p className={cn("text-2xl font-bold tabular-nums sm:text-3xl", summary.left < 0 && "text-destructive")}>
                      {formatCurrency(summary.left, summary.currency)}
                    </p>
                  </div>
                  <dl className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-muted-foreground">{t("personalLedger.income", "Money in")}</dt>
                      <dd className="font-semibold tabular-nums">{formatCurrency(summary.income, summary.currency)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("personalLedger.expense", "Money out")}</dt>
                      <dd className="font-semibold tabular-nums">{formatCurrency(summary.spent, summary.currency)}</dd>
                      {summary.shared > 0 && (
                        <dd className="text-xs text-muted-foreground">
                          {t("personalLedger.ofWhichShared", "{{amount}} from shared expenses", {
                            amount: formatCurrency(summary.shared, summary.currency),
                          })}
                        </dd>
                      )}
                    </div>
                  </dl>
                </CardContent>
              </Card>
            ))}

            {rows.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                <BrandScene name="money" className="mx-auto mb-3" />
                <p>{t("personalLedger.empty", "Nothing recorded this month yet.")}</p>
              </div>
            ) : (
              <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
                {rows.map((row) => {
                  const content = (
                    <>
                      <span className="min-w-0 flex-1 text-left">
                        <span className="block truncate text-sm font-medium">{row.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {dateUtils.formatShort(row.date)} · {row.category}
                        </span>
                      </span>
                      <span className={cn("shrink-0 text-sm font-semibold tabular-nums", row.isIncome && getOweStatusColors("owed").text)}>
                        {row.isIncome ? "+" : "-"}{formatCurrency(row.amount, row.currency)}
                      </span>
                    </>
                  );
                  return (
                    <li key={row.id}>
                      {row.entry ? (
                        <button
                          type="button"
                          className="flex min-h-14 w-full items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                          onClick={() => { tap(); setEditing(row.entry!); }}
                        >
                          {content}
                        </button>
                      ) : (
                        <div className="flex min-h-14 items-center gap-3 px-4 py-3">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </PageContent>

      {editing && (
        <EntryDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          entry={editing === "new" ? undefined : editing}
          isSaving={addEntry.isPending || updateEntry.isPending || deleteEntry.isPending}
          onSave={(input) => void handleSave(input)}
          onDelete={editing === "new" ? undefined : () => void run(deleteEntry.mutateAsync(editing.id))}
        />
      )}
    </PageContainer>
  );
}
