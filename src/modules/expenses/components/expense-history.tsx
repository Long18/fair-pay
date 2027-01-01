import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/ui/card";
import { ChevronDownIcon, HistoryIcon, Loader2Icon } from "@/components/ui/icons";
import { journeyTracking } from "@/lib/journey-tracking";
import { formatCurrency } from "@/lib/locale-utils";
import { dateUtils } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
import { supabaseClient } from "@/utility/supabaseClient";

interface FieldChange {
  field: string;
  old: string | number | null;
  new: string | number | null;
}

type HistoryRow = { happened_at: string; actor_name: string | null } & (
  | { kind: "created"; detail: { amount: number; currency: string } }
  | { kind: "updated"; detail: FieldChange[] }
  | { kind: "share_changed"; detail: { person: string | null; old: number; new: number } }
  | { kind: "paid"; detail: { from?: string; to?: string; amount: number; currency: string; note?: string } }
);

/** Who changed what on this expense, newest first. Loaded only when opened. */
export function ExpenseHistory({ expenseId, currency }: { expenseId: string; currency: string }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  const { data: rows = [], isLoading, isError } = useQuery({
    queryKey: ["expense", "history", expenseId],
    enabled: isOpen,
    queryFn: async () => {
      const { data, error } = await supabaseClient.rpc("get_expense_history", { p_expense_id: expenseId });
      if (error) throw new Error(error.message);
      return (data ?? []) as HistoryRow[];
    },
  });

  const fieldLabel = (field: string) => t(`expenses.history.fields.${field}`, field);

  const fieldValue = ({ field }: FieldChange, value: string | number | null) => {
    if (value === null || value === "") return t("expenses.history.empty", "empty");
    if (field === "amount") return formatCurrency(Number(value), currency);
    if (field === "expense_date") return dateUtils.formatShort(String(value));
    return String(value);
  };

  const describe = (row: HistoryRow): string[] => {
    switch (row.kind) {
      case "created":
        return [t("expenses.history.created", "Added this expense, {{amount}}", {
          amount: formatCurrency(Number(row.detail.amount), row.detail.currency),
        })];
      case "updated":
        return row.detail.map((change) =>
          `${fieldLabel(change.field)}: ${fieldValue(change, change.old)} → ${fieldValue(change, change.new)}`);
      case "share_changed":
        return [t("expenses.history.shareChanged", "{{person}}'s share: {{old}} → {{new}}", {
          person: row.detail.person ?? t("profile.unknown", "Unknown"),
          old: formatCurrency(Number(row.detail.old), currency),
          new: formatCurrency(Number(row.detail.new), currency),
        })];
      case "paid":
        return [t("expenses.history.paid", "{{from}} paid {{to}} {{amount}}", {
          from: row.detail.from ?? t("profile.unknown", "Unknown"),
          to: row.detail.to ?? t("profile.unknown", "Unknown"),
          amount: formatCurrency(Number(row.detail.amount), row.detail.currency),
        }), ...(row.detail.note ? [row.detail.note] : [])];
    }
  };

  return (
    <Card className="rounded-[1.25rem] border-0 py-0 shadow-none">
      <button
        type="button"
        className="flex min-h-14 w-full cursor-pointer items-center justify-between rounded-[1.25rem] px-[1.125rem] transition-colors hover:bg-muted/30 md:px-8"
        aria-expanded={isOpen}
        onClick={() => {
          if (!isOpen) {
            journeyTracking.trackEvent({
              event_name: "expense_history_opened",
              event_category: "expense",
              page_path: window.location.pathname,
              flow_name: "expense-detail",
              step_name: "history",
            });
          }
          setIsOpen(!isOpen);
        }}
      >
        <span className="flex items-center gap-2 text-sm font-medium">
          <HistoryIcon className="h-4 w-4 text-muted-foreground" />
          {t("expenses.history.title", "Change history")}
        </span>
        <ChevronDownIcon className={cn("h-4 w-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
      </button>
      {isOpen && (
        <CardContent className="px-4 pb-4 pt-0 md:px-6">
          {isLoading ? (
            <Loader2Icon className="mx-auto my-4 h-5 w-5 animate-spin text-muted-foreground" />
          ) : isError ? (
            <p className="text-sm text-muted-foreground">
              {t("expenses.history.failed", "Could not load the history.")}
            </p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("expenses.history.none", "No changes recorded.")}
            </p>
          ) : (
            <ol className="space-y-3">
              {rows.map((row, index) => (
                <li key={`${row.happened_at}-${index}`} className="text-sm">
                  {describe(row).map((line) => <p key={line}>{line}</p>)}
                  <p className="text-xs text-muted-foreground">
                    {[row.actor_name, `${dateUtils.formatShort(row.happened_at)} ${dateUtils.formatTime(row.happened_at)}`].filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      )}
    </Card>
  );
}
