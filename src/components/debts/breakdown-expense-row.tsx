import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { formatCurrency } from "@/lib/locale-utils";
import { trackEvent } from "@/lib/analytics/track";
import { formatCompactAmount, formatExpenseDay } from "@/lib/debt-row-format";
import { cn } from "@/lib/utils";

export interface BreakdownExpenseRowProps {
  id: string;
  splitId: string;
  description: string;
  amount: number;
  currency: string;
  expenseDate: string;
  groupName?: string | null;
  category?: string | null;
  myShare: number;
  /** Already paid part of a partly paid share. */
  settledAmount?: number;
  direction: "i_owe" | "they_owe";
  paidByName: string;
  status: "paid" | "unpaid" | "partial";
  isSettled: boolean;
  settledAt?: string | null;
  isSelected: boolean;
  /** False when the viewer may not mark this item as paid. */
  isSelectable?: boolean;
  onSelectChange: (splitId: string, checked: boolean) => void;
  /** Part of this share the debtor says is paid and the creditor has not confirmed. */
  waitingAmount?: number;
  onInlineSettle?: (splitId: string) => void;
  canSettle?: boolean;
}

function formatSignedCurrency(amount: number, currency: string) {
  const sign = amount < 0 ? "−" : "+";
  return `${sign}${formatCurrency(Math.abs(amount), currency)}`;
}

export function BreakdownExpenseRow({
  id,
  splitId,
  description,
  amount,
  currency,
  expenseDate,
  groupName,
  category,
  myShare,
  settledAmount = 0,
  direction,
  paidByName,
  status,
  isSettled,
  settledAt,
  isSelected,
  isSelectable = true,
  waitingAmount = 0,
  onSelectChange,
}: BreakdownExpenseRowProps) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();

  const expenseUrl = `/expenses/show/${id}`;
  const signedAmount = direction === "i_owe" ? -myShare : myShare;

  const contextParts = [
    formatExpenseDay(expenseDate, i18n.language),
    t("debts.expenseTotal", "total {{amount}}", {
      amount: formatCompactAmount(amount, currency),
    }),
    t("debts.paidByContext", "{{name}} paid", { name: paidByName }),
  ];

  if (isSettled && settledAt) {
    contextParts.push(
      t("debts.settledOn", "Settled {{date}}", { date: formatExpenseDay(settledAt, i18n.language) })
    );
  } else if (groupName) {
    contextParts.push(groupName);
  } else if (category) {
    contextParts.push(category);
  }

  const rowBody = (
    <Link
      to={expenseUrl}
      onClick={() =>
        trackEvent({
          eventName: "debt_expense_clicked",
          expenseId: id,
          flowName: "debt-view",
          stepName: "expense",
          properties: { source: "breakdown", direction, is_settled: isSettled },
        })
      }
      state={{ from: pathname }}
      className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-start gap-3"
    >
      <div className="min-w-0">
        <p
          className={cn(
            "truncate text-sm font-medium text-foreground",
            isSettled && "text-muted-foreground"
          )}
        >
          {description}
        </p>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {contextParts.join(" · ")}
        </p>
      </div>

      <div className="flex flex-col items-end gap-1 text-right">
        <p
          className={cn(
            "break-all text-sm font-semibold tabular-nums sm:break-normal",
            direction === "i_owe"
              ? "text-semantic-negative"
              : "text-semantic-positive",
            isSettled && "text-muted-foreground"
          )}
        >
          {formatSignedCurrency(signedAmount, currency)}
        </p>
        {waitingAmount > 0 ? (
          <p className="text-[11px] tabular-nums text-status-warning-foreground">
            {waitingAmount < myShare - 1 ? t("claims.rowWaitingPart", { amount: formatCompactAmount(waitingAmount, currency) }) : t("claims.rowWaiting")}
          </p>
        ) : null}
        {status === "partial" ? (
          <p className="text-[11px] tabular-nums text-muted-foreground">
            {t("debts.partlyPaid", "{{amount}} paid", {
              amount: formatCompactAmount(settledAmount, currency),
            })}
          </p>
        ) : null}
      </div>
    </Link>
  );

  if (isSettled || !isSelectable) {
    return (
      <div className="flex min-h-11 w-full items-start gap-3 px-3 py-2.5 sm:px-4">
        <div className="size-5 shrink-0" aria-hidden />
        {rowBody}
      </div>
    );
  }

  return (
    <label
      className={cn(
        "flex min-h-11 w-full cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors sm:px-4",
        isSelected && "bg-primary/5",
        !isSelected && "hover:bg-muted/35"
      )}
    >
      <Checkbox
        checked={isSelected}
        onCheckedChange={(checked) => {
          if (checked !== "indeterminate") {
            onSelectChange(splitId, checked);
          }
        }}
        className="mt-2 size-5 shrink-0 rounded-md"
        aria-label={t("debts.selectExpense", "Select {{description}}", {
          description,
        })}
      />
      {rowBody}
    </label>
  );
}
