import { useTranslation } from "react-i18next";
import { usePaymentClaims } from "@/hooks/balance/use-payment-claims";
import { formatCompactAmount } from "@/lib/debt-row-format";

/** On the balances list: money with this person that still needs a confirmation. */
export function WaitingTag({ personId, suffix = false }: { personId: string | null; suffix?: boolean }) {
  const { t } = useTranslation();
  const { claimsWith } = usePaymentClaims();
  const waiting = personId ? claimsWith(personId).filter((claim) => claim.status === "waiting") : [];
  if (!waiting.length) return null;
  const forMe = waiting.some((claim) => claim.from_id === personId);
  const amount = formatCompactAmount(waiting.reduce((sum, claim) => sum + claim.amount, 0), waiting[0].currency);
  return (
    <span className="text-xs text-status-warning-foreground">
      {forMe ? t("claims.tagForMe", { amount }) : t("claims.tagWaiting", { amount })}
      {suffix ? " · " : ""}
    </span>
  );
}
