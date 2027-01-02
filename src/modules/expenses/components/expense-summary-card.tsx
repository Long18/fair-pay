import { useCallback, memo, type ReactNode } from "react";
import { useCategoryName } from "@/components/spending/use-category-name";
import { getInitials } from "@/components/user-display";
import { getCategoryMeta } from "../lib/categories";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  PencilIcon,
  Trash2Icon,
  ShareIcon,
  MoreVerticalIcon,
  RepeatIcon,
  CalendarIcon,
  PauseIcon,
  PlayIcon,
} from "@/components/ui/icons";
import { formatDate, formatNumber, formatCurrency } from "@/lib/locale-utils";
import { getOweStatusColors } from "@/lib/status-colors";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { vi, enUS } from "date-fns/locale";
import { getFrequencyDescription } from "../types/recurring";
import type { RecurringExpense } from "../types/recurring";
import { buildExpenseShareUrl } from "../utils/share-url";
import { useHaptics } from "@/hooks/use-haptics";
import { SharePlatformPicker } from "@/components/share/share-platform-picker";
import { currencyUnit } from "@/lib/format-utils";
import { PaidStamp } from "@/components/brand/paper";
import { BillStrip } from "./bill-strip";
import { owing, shortName, stillOwes, type BillPerson } from "./bill-layout";

interface ExpenseSummaryCardProps {
  expense: {
    id: string;
    description: string;
    amount: number;
    currency: string;
    expense_date: string;
    created_at?: string;
    updated_at?: string;
    category?: string;
    paid_by_user_id: string;
    is_payment?: boolean;
    comment?: string;
    profiles?: {
      id: string;
      full_name: string;
      avatar_url?: string;
    };
  };
  canEdit: boolean;
  isLoan: boolean;
  borrowerName?: string;
  recurringData?: (RecurringExpense & { expenses?: unknown }) | null;
  userPosition?: {
    iOwe: number;
    iAmOwed: number;
    netPosition: number;
    isSettled: boolean;
  };
  /** Nobody owes anything on this expense any more. */
  everyonePaid: boolean;
  /** Everyone with a share, for the bill that is sewn back together as they pay. */
  people: BillPerson[];
  onEdit: () => void;
  onDelete: () => void;
  /** How the viewer pays their share, inside the panel that says what it is. */
  pay?: ReactNode;
  /** Signed out: what is still open on the whole expense, and where to send it. */
  guestPay?: { people: number; amount: number; pay: ReactNode };
}

export const ExpenseSummaryCard = memo(({
  expense,
  canEdit,
  isLoan,
  borrowerName,
  recurringData,
  userPosition,
  everyonePaid,
  onEdit,
  onDelete,
  pay,
  guestPay,
  people,
}: ExpenseSummaryCardProps) => {
  const { t, i18n } = useTranslation();
  const { tap, warning } = useHaptics();
  const dateLocale = i18n.language === "vi" ? vi : enUS;
  const categoryName = useCategoryName();
  const amountText = formatNumber(expense.amount);

  // Say who is missing by name while the names still fit in a sentence
  const missing = owing(people);
  const who = missing.length > 2
    ? t("expenses.bill.people", { count: missing.length })
    : missing.length === 2
      ? t("expenses.bill.both", { first: shortName(missing[0].name), second: shortName(missing[1].name) })
      : missing[0]?.name;
  const partly = missing.length === 1 && missing[0].paid > 0;
  const whoOwes = (toYou: boolean) =>
    t(`expenses.bill.${partly ? "partly" : "owes"}${toYou ? "You" : ""}`, { who, count: missing.length });
  const strip = people.length > 1 ? <div className="w-full pb-1 pt-2"><BillStrip people={people} currency={expense.currency} /></div> : null;

  const getShareUrl = useCallback(() => {
    return buildExpenseShareUrl(expense, window.location.href);
  }, [expense]);
  const getDestinationUrl = useCallback(() => {
    return `${window.location.origin}/expenses/show/${expense.id}`;
  }, [expense.id]);

  const statusColors = userPosition
    ? getOweStatusColors(
        userPosition.iOwe > 0 ? "owe" : userPosition.iAmOwed > 0 ? "owed" : "neutral"
      )
    : null;

  return (
    <div>
        {/* Header: Title + Date + Actions */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center gap-2.5">
              <h1 className="break-words text-[1.625rem] font-bold leading-tight tracking-tight [overflow-wrap:anywhere] md:text-[2.125rem]">
                {expense.description}
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              {expense.category ? `${categoryName(getCategoryMeta(expense.category).name)}, ` : ""}
              {formatDate(expense.expense_date, {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>

          {/* Actions */}
          <div className="-mr-2.5 flex shrink-0 items-center">
            <SharePlatformPicker
              shareUrl={getShareUrl}
              destinationUrl={getDestinationUrl}
              title={expense.description}
              text={`Check out this expense: ${expense.description}`}
              entityType="expense"
              entityId={expense.id}
              campaign="expense_share"
              content="expense_summary_share_button"
              templateKey="expense_summary_share_button"
              successMessage={t("common.shareOpened", "Share link opened")}
              copyMessage={t("common.linkCopied", "Link copied to clipboard")}
              errorMessage={t("common.shareError", "Failed to share link")}
              trigger={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 rounded-xl"
                  onClick={tap}
                  aria-label={t("common.share", "Share")}
                >
                  <ShareIcon className="h-4 w-4" />
                </Button>
              }
            />

            {canEdit && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-11 rounded-xl" aria-label={t("common.moreActions")} onClick={() => tap()}>
                    <MoreVerticalIcon className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={() => { tap(); onEdit(); }}>
                    <PencilIcon className="h-4 w-4 mr-2" />
                    {t("common.edit", "Edit")}
                  </DropdownMenuItem>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <DropdownMenuItem
                        onSelect={(e) => e.preventDefault()}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2Icon className="h-4 w-4 mr-2" />
                        {t("common.delete", "Delete")}
                      </DropdownMenuItem>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-xl">
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          {t("expenses.deleteTitle", "Delete Expense?")}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          {t(
                            "expenses.deleteDescription",
                            "This action cannot be undone. This will permanently delete this expense and all associated splits."
                          )}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t("common.cancel", "Cancel")}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => { warning(); onDelete(); }}>
                          {t("common.delete", "Delete")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {isLoan && (
          <Badge variant="outline" className="mt-3 w-fit text-xs">
            {t("expenses.loan")}
          </Badge>
        )}

        {/* Amount + Payer */}
        <div className="@container mt-4">
          <div className="flex flex-col items-start justify-between gap-x-6 gap-y-3 @md:flex-row @md:items-end">
            <p className="max-w-full">
              <span className="sr-only">{isLoan ? t("expenses.loanAmount") : t("expenses.totalAmount")}: </span>
              <span
                className="block whitespace-nowrap font-bold leading-none tracking-tight tabular-nums"
                style={{ fontSize: `min(3.5rem, calc(${(150 / (amountText.length + 1.5)).toFixed(1)}cqw))` }}
              >
                {amountText} <span className="text-[0.5em] tracking-normal">{currencyUnit(expense.currency)}</span>
              </span>
            </p>
            <div className="flex min-w-0 max-w-full items-center gap-2.5">
              <Avatar className="size-10 shrink-0">
                <AvatarImage src={expense.profiles?.avatar_url || undefined} alt={expense.profiles?.full_name} />
                <AvatarFallback className="bg-muted text-xs font-medium">
                  {getInitials(expense.profiles?.full_name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 leading-tight">
                <p className="text-[13px] text-muted-foreground">{isLoan ? t("expenses.lentBy") : t("expenses.paidBy")}</p>
                <p className="truncate font-semibold">{expense.profiles?.full_name || t("profile.unknown")}</p>
                {isLoan && borrowerName ? (
                  <p className="truncate text-[13px] text-muted-foreground">{t("expenses.lentTo", { name: borrowerName })}</p>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Your Position */}
        {userPosition && (
          <div
            className={cn(
              "mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 rounded-2xl px-4 py-3",
              userPosition.iOwe > 0 ? "bg-status-error-bg" : "bg-primary/10",
            )}
          >
            <p className="font-semibold">
              {userPosition.isSettled
                ? t(everyonePaid ? "expenses.receipt.allPaid" : "expenses.receipt.youPaid")
                : userPosition.iOwe > 0
                  ? t("expenses.receipt.youOwe")
                  : whoOwes(true)}
            </p>
            {userPosition.isSettled ? (
              <PaidStamp label={t("expenses.paid", "Paid")} />
            ) : (
              <p className={cn("whitespace-nowrap text-xl font-bold tabular-nums md:text-2xl", statusColors?.text)}>
                {userPosition.netPosition > 0 ? "+" : "-"}
                {formatCurrency(Math.abs(userPosition.netPosition), expense.currency)}
              </p>
            )}
            {strip}
            {pay && userPosition.iOwe > 0 ? <div className="w-full pb-1">{pay}</div> : null}
          </div>
        )}

        {guestPay ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 rounded-2xl bg-status-error-bg px-4 py-3">
            <p className="font-semibold">{t("payments.here.open", { count: guestPay.people })}</p>
            <p className="whitespace-nowrap text-xl font-bold tabular-nums text-status-error-foreground md:text-2xl">{formatCurrency(guestPay.amount, expense.currency)}</p>
            {strip}
            <div className="w-full pb-1">{guestPay.pay}</div>
          </div>
        ) : null}

        {/* Someone looking on: no share of their own, or signed out after everyone has paid */}
        {!userPosition && !guestPay && people.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 rounded-2xl bg-primary/10 px-4 py-3">
            <p className="font-semibold">{everyonePaid ? t("expenses.receipt.allPaid") : whoOwes(false)}</p>
            {everyonePaid ? (
              <PaidStamp label={t("expenses.paid", "Paid")} />
            ) : (
              <p className="whitespace-nowrap text-xl font-bold tabular-nums md:text-2xl">{formatCurrency(missing.reduce((sum, person) => sum + stillOwes(person), 0), expense.currency)}</p>
            )}
            {strip}
          </div>
        ) : null}

        {/* Recurring Info - inline */}
        {recurringData && (
          <>
            <Separator className="my-4" />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded bg-blue-100 dark:bg-blue-900/30">
                  <RepeatIcon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                </div>
                <span className="text-sm font-medium">{t("recurring.scheduleInfo", "Recurring Schedule")}</span>
                <Badge
                  variant={recurringData.is_active ? "default" : "secondary"}
                  className={cn("text-xs", recurringData.is_active && "bg-blue-600 hover:bg-blue-700")}
                >
                  {recurringData.is_active ? (
                    <><PlayIcon className="h-3 w-3 mr-0.5" />{t("recurring.active", "Active")}</>
                  ) : (
                    <><PauseIcon className="h-3 w-3 mr-0.5" />{t("recurring.paused", "Paused")}</>
                  )}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3 text-xs">
              <div>
                <p className="text-muted-foreground">{t("recurring.frequency", "Frequency")}</p>
                <p className="font-medium mt-0.5">
                  {getFrequencyDescription(recurringData.frequency as "weekly" | "bi_weekly" | "monthly" | "quarterly" | "yearly" | "custom", recurringData.interval)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">{t("recurring.nextCreation", "Next creation")}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <CalendarIcon className="h-3 w-3 text-muted-foreground" />
                  <p className="font-medium">
                    {format(new Date(recurringData.next_occurrence), "PPP", { locale: dateLocale })}
                  </p>
                </div>
              </div>
              {recurringData.end_date && (
                <div>
                  <p className="text-muted-foreground">{t("recurring.endsOn", "Ends on")}</p>
                  <p className="font-medium mt-0.5">
                    {format(new Date(recurringData.end_date), "PPP", { locale: dateLocale })}
                  </p>
                </div>
              )}
              {recurringData.prepaid_until && (
                <div>
                  <p className="text-muted-foreground">{t("recurring.prepaid.prepaidUntil", "Prepaid until")}</p>
                  <p className="font-medium text-green-600 mt-0.5">
                    {format(new Date(recurringData.prepaid_until), "PPP", { locale: dateLocale })}
                  </p>
                </div>
              )}
            </div>
          </>
        )}
    </div>
  );
});

ExpenseSummaryCard.displayName = "ExpenseSummaryCard";
