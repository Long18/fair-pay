import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AlertTriangleIcon } from "@/components/ui/icons";
import { formatCurrency } from "@/lib/locale-utils";
import { claimTime } from "./claim-rules";
import type { PaymentClaim } from "./types";

/** One quiet line under the balance: what is waiting, or why the debt is open again. */
export function ClaimStatusLine({ claim, mine, onView }: { claim: PaymentClaim; mine: boolean; onView: () => void }) {
  const { t } = useTranslation();
  const amount = formatCurrency(claim.amount, claim.currency);
  const received = claim.received ?? 0;
  if (claim.status === "waiting") {
    return (
      <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-sm text-status-warning-foreground">
        <Clock size={14} className="shrink-0" aria-hidden />
        <span>{mine ? t("claims.lineWaiting", { name: claim.to_name, amount }) : t("claims.lineReported", { name: claim.from_name, amount })}</span>
        <span className="text-muted-foreground">{claimTime(claim.created_at, t)}</span>
        {mine ? (
          <button type="button" onClick={onView} className="min-h-8 cursor-pointer px-1 font-medium text-foreground underline underline-offset-4 hover:text-primary">
            {t("claims.viewOrWithdraw")}
          </button>
        ) : null}
      </p>
    );
  }
  return (
    <p className="mx-auto max-w-sm text-pretty text-sm text-status-warning-foreground">
      <AlertTriangleIcon className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" />
      <span>
        {claim.status === "short"
          ? t("claims.lineShort", { name: claim.to_name, received: formatCurrency(received, claim.currency), missing: formatCurrency(claim.amount - received, claim.currency) })
          : claim.status === "cancelled"
            ? t("claims.lineCancelled", { amount })
            : t("claims.lineRejected", { name: claim.to_name, amount })}
      </span>
    </p>
  );
}
