import { useEffect, useState } from "react";
import { useGetIdentity, useGo } from "@refinedev/core";
import { Navigate, useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { QuickSettlementDialog } from "@/components/payments/quick-settlement-dialog";
import { ResponsiveDialog } from "@/components/refine-ui/responsive-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CheckCircle2Icon, Loader2Icon } from "@/components/ui/icons";
import { getInitials } from "@/components/user-display";
import { useAggregatedDebts, type AggregatedDebt } from "@/hooks/balance/use-aggregated-debts";
import { useReportDebtPaid } from "@/hooks/balance/use-report-debt-paid";
import { useHaptics } from "@/hooks/use-haptics";
import { journeyTracking } from "@/lib/journey-tracking";
import { formatCurrency } from "@/lib/locale-utils";
import { markOnboardingStep } from "@/modules/onboarding/utils/mark-step";
import type { Profile } from "@/modules/profile/types";

/** Settle up: everyone you owe, each with a single "I paid" tap. */
export const PaymentCreate = () => {
  const { groupId, friendshipId } = useParams<{ groupId?: string; friendshipId?: string }>();
  const [searchParams] = useSearchParams();
  const go = useGo();
  const { t } = useTranslation();
  const { success } = useHaptics();
  const { data: identity } = useGetIdentity<Profile>();
  const { data: debts, isLoading } = useAggregatedDebts();
  const { reportPaid, isReporting } = useReportDebtPaid();
  const [partialDebt, setPartialDebt] = useState<AggregatedDebt | null>(null);

  useEffect(() => {
    journeyTracking.trackFormView("payment-create", "debt-list");
  }, []);

  // Older links name the person to pay: go straight to them
  const toUser = searchParams.get("to_user") || searchParams.get("toUser");
  if (toUser) return <Navigate to={`/debts/${toUser}`} replace />;

  const creditors = debts.filter((debt) => debt.i_owe_them && debt.counterparty_id);

  const handleClose = () => {
    if (groupId) go({ to: `/groups/show/${groupId}` });
    else if (friendshipId) go({ to: `/friends/${friendshipId}` });
    else go({ to: "/" });
  };

  const handlePaid = async (creditorId: string, creditorName: string) => {
    const result = await reportPaid({ creditorId, creditorName });
    if (!result.success) return;
    success();
    markOnboardingStep(identity?.id, "settle");
  };

  if (partialDebt?.counterparty_id) {
    const creditorId = partialDebt.counterparty_id;
    return (
      <QuickSettlementDialog
        open
        onOpenChange={(open) => { if (!open) setPartialDebt(null); }}
        recipientName={partialDebt.counterparty_name}
        recipientId={creditorId}
        amount={Number(partialDebt.remaining_amount ?? partialDebt.amount)}
        currency={partialDebt.currency}
        isLoading={isReporting}
        onConfirm={async (data) => {
          const result = await reportPaid({
            creditorId,
            creditorName: partialDebt.counterparty_name,
            amount: data.amount,
            method: data.paymentMethod,
            note: data.notes,
            paidOn: data.paymentDate,
          });
          if (!result.success) throw new Error("payment not recorded");
          markOnboardingStep(identity?.id, "settle");
          setPartialDebt(null);
        }}
      />
    );
  }

  return (
    <ResponsiveDialog
      open={true}
      onOpenChange={handleClose}
      title={t("payments.settleUp", "Settle Up")}
      className="max-w-md"
    >
      <div className="py-2">
        {isLoading && creditors.length === 0 ? (
          <div className="flex items-center justify-center py-10">
            <Loader2Icon size={28} className="animate-spin text-muted-foreground" />
          </div>
        ) : creditors.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <CheckCircle2Icon size={32} className="text-semantic-positive" />
            <p className="text-sm text-muted-foreground">
              {t("balances.youDontOweAnyone", "You don't owe anyone")}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-border/60">
            {creditors.map((debt) => (
              <li key={`${debt.counterparty_id}-${debt.currency}`} className="flex items-center gap-3 py-2.5">
                <button
                  type="button"
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
                  onClick={() => setPartialDebt(debt)}
                >
                  <Avatar className="size-9 shrink-0">
                    <AvatarImage src={debt.counterparty_avatar_url} alt="" />
                    <AvatarFallback className="text-xs">{getInitials(debt.counterparty_name)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{debt.counterparty_name}</span>
                    <span className="block text-sm tabular-nums text-semantic-negative">
                      {formatCurrency(Number(debt.remaining_amount ?? debt.amount), debt.currency)}
                    </span>
                  </span>
                </button>
                <Button
                  className="min-h-11 shrink-0"
                  disabled={isReporting}
                  onClick={() => void handlePaid(debt.counterparty_id!, debt.counterparty_name)}
                >
                  {t("debts.iPaid", "I paid")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ResponsiveDialog>
  );
};
