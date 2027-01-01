import { useState } from "react";
import { PaidStamp } from "@/components/brand/paper";
import { CheckCircle2Icon, Loader2Icon } from "@/components/ui/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getInitials, UserGroupStack } from "@/components/user-display";
import { PaymentMethodDropdown } from "@/modules/payments/components/payment-method-dropdown";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatNumber } from "@/lib/locale-utils";
import { getSplitRemaining } from "@/modules/payments/hooks/use-balance-calculation";
import { useTranslation } from "react-i18next";
import { useHaptics } from "@/hooks/use-haptics";
import type { ExpenseSplit } from "@/modules/expenses/types";
import { currencyUnit } from "@/lib/format-utils";

type SplitWithProfile = ExpenseSplit & {
  profiles?: {
    id: string;
    full_name: string;
    avatar_url?: string;
    email?: string;
  };
};

interface ExpenseSplitCardProps {
  split: SplitWithProfile;
  expense: {
    is_payment?: boolean;
    currency: string;
    paid_by_user_id: string;
  };
  payoutRecipient?: {
    userId: string;
    fullName: string;
    usesModeratorPayout: boolean;
  } | null;
  isCurrentUser: boolean;
  isPayer: boolean;
  /** This row is the person who paid the bill: nothing to collect from them. */
  paidTheBill?: boolean;
  canSettle: boolean;
  isSettling: boolean;
  isLoan?: boolean;
  onSettle: (split: SplitWithProfile) => void;
  onPaymentComplete: () => void;
  /** Shown on the viewer's own unpaid share: one tap marks it paid. */
  onMarkPaid?: (split: SplitWithProfile) => void;
  /** Reported as paid, the payer has not confirmed yet. */
  isWaiting?: boolean;
}

export const ExpenseSplitCard = ({
  split,
  expense,
  payoutRecipient,
  isCurrentUser,
  isPayer,
  paidTheBill = false,
  canSettle,
  isSettling,
  isLoan,
  onSettle,
  onPaymentComplete,
  onMarkPaid,
  isWaiting = false,
}: ExpenseSplitCardProps) => {
  const { t } = useTranslation();
  const { tap, success } = useHaptics();

  const settledAmount = split.settled_amount ?? 0;
  const remainingAmount = expense.is_payment || paidTheBill ? 0 : getSplitRemaining(split);
  const isSplitSettled = remainingAmount <= 0.01;
  const isPartiallySettled = !isSplitSettled && settledAmount > 0;
  const canPayOnline = isCurrentUser && !isSplitSettled && !isPayer && !!split.user_id;
  const canMarkPaid = canPayOnline && !!onMarkPaid;
  const paymentRecipientId = payoutRecipient?.userId ?? expense.paid_by_user_id;
  // Stamp it only when it changes in front of the viewer, not on every visit
  const [wasSettled, setWasSettled] = useState(isSplitSettled);
  const [justPaid, setJustPaid] = useState(false);
  if (wasSettled !== isSplitSettled) {
    setWasSettled(isSplitSettled);
    setJustPaid(isSplitSettled);
  }

  const unit = currencyUnit(expense.currency);
  const note = isPartiallySettled
    ? t("expenses.receipt.paidSoFar", { amount: `${formatNumber(settledAmount)} ${unit}` })
    : isLoan
      ? t(paidTheBill ? "expenses.lender" : "expenses.borrower")
      : paidTheBill
        ? t("expenses.receipt.paidTheBill")
        : isSplitSettled
          ? String(t(`expenses.${split.split_method}`, split.split_method))
          : isWaiting
            ? t("claims.waitingShort")
            : t("expenses.unpaid");
  const hasOwnActions = canMarkPaid || canPayOnline;

  return (
    <div className="@container" data-slot="split-row">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 py-3.5 md:py-4">
        <Avatar className="size-11 shrink-0">
          <AvatarImage src={split.profiles?.avatar_url || undefined} alt={split.profiles?.full_name} />
          <AvatarFallback className="bg-muted text-sm font-medium">{getInitials(split.profiles?.full_name)}</AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <p className="break-words font-semibold leading-snug">
              {split.profiles?.full_name || split.pending_email || t("profile.unknown")}
              {isCurrentUser && <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">({t("common.you")})</span>}
            </p>
            {split.profiles?.id && <UserGroupStack userId={split.profiles.id} size="xs" />}
          </div>
          <p className="text-[13px] leading-snug text-muted-foreground">{note}</p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5 @lg:flex-row @lg:items-center @lg:gap-4">
          <p className="whitespace-nowrap text-[17px] font-bold tabular-nums">
            {formatNumber(isPartiallySettled ? remainingAmount : split.computed_amount)} {unit}
          </p>
          {isSplitSettled ? (
            <span className="flex justify-end @lg:w-[7.25rem]">
              <PaidStamp label={t("expenses.paid", "Paid")} fresh={justPaid} />
            </span>
          ) : canSettle ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  className="h-11 rounded-xl px-4 text-sm font-semibold @lg:min-w-[7.25rem]"
                  onClick={() => { success(); onSettle(split); }}
                  disabled={isSettling}
                >
                  {isSettling ? <Loader2Icon className="size-4 animate-spin" /> : t("expenses.settle", "Settle")}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" maxWidth="300px">
                {t("expenses.settleTooltip", "Mark this payment as received manually (no money transfer)")}
              </TooltipContent>
            </Tooltip>
          ) : null}
        </div>

        {/* The viewer's own share: two ways to close it, full width where space is short */}
        {hasOwnActions && (
          <div className="flex w-full flex-wrap gap-2 @lg:justify-end [&>*]:flex-1 @lg:[&>*]:flex-none">
            {canMarkPaid && (
              <Button
                size="sm"
                variant={isWaiting ? "secondary" : "outline"}
                className="min-h-[44px] rounded-xl px-4 text-sm font-semibold"
                onClick={() => { tap(); onMarkPaid?.(split); }}
                disabled={isSettling}
              >
                <CheckCircle2Icon className="size-4" />
                {isWaiting ? t("claims.waitingShort") : t("debts.iPaid", "I paid")}
              </Button>
            )}
            {canPayOnline && (
              <PaymentMethodDropdown
                split={split}
                payeeId={paymentRecipientId}
                payeeName={payoutRecipient?.fullName}
                allowSepay={!payoutRecipient?.usesModeratorPayout}
                onPaymentComplete={onPaymentComplete}
                className="rounded-xl px-4 text-sm font-semibold"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
