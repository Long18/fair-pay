import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/locale-utils";
import { claimRows, slipSeed } from "./claim-rules";
import { SlipAmount } from "./slip/slip-amount";
import { SlipStage } from "./slip/slip-stage";
import { TornSlip } from "./slip/torn-slip";
import type { PaymentClaim } from "./types";

/** The debtor's view: stitched while it waits, then healed or torn by the answer. */
export function ClaimSlip({ claim, onClose, onWithdraw }: { claim: PaymentClaim; onClose: () => void; onWithdraw: () => void }) {
  const { t } = useTranslation();
  const [leaving, setLeaving] = useState(false);
  const [shown, setShown] = useState(false);
  const withdrawing = useRef(false);
  const { status } = claim;
  const waiting = status === "waiting";
  const items = useMemo(() => claimRows(claim, t), [claim, t]);
  const name = claim.to_name;
  const money = (value: number) => formatCurrency(value, claim.currency);

  // Let the stitched slip be seen first, then let the answer happen to it.
  useEffect(() => {
    const timer = setTimeout(() => setShown(!waiting), waiting ? 0 : 650);
    return () => clearTimeout(timer);
  }, [waiting]);
  const refused = shown && status === "rejected";
  const got = shown && !refused ? claim.received ?? 0 : 0;

  const hint = !shown
    ? t("claims.threadHint", { name })
    : status === "confirmed"
      ? t("claims.allDone")
      : status === "short"
        ? t("claims.stillMissing", { amount: money(claim.amount - got) })
        : t("claims.checkAgain");

  return (
    <SlipStage
      title={waiting ? t("claims.waitingFor", { name }) : t("claims.hasAnswered", { name })}
      arrives="here"
      leaving={leaving ? "back" : null}
      onClose={() => setLeaving(true)}
      onLeft={() => { if (withdrawing.current) onWithdraw(); onClose(); }}
      slip={
        <TornSlip
          seed={slipSeed(claim.from_id, claim.to_id)}
          currency={claim.currency}
          items={items}
          left={{ name: claim.from_name, avatar: claim.from_avatar }}
          right={{ name, avatar: claim.to_avatar }}
          mode="seal"
          value={got}
          locked
          torn={refused}
          label={t("claims.amountReceived")}
        />
      }
    >
      <div className="text-center">
        <p className="text-sm font-medium text-muted-foreground">
          {!shown ? t("claims.youReported") : refused ? t("claims.theyDidNotReceive", { name }) : t("claims.theyReceived", { name })}
        </p>
        <SlipAmount value={shown && status === "short" ? got : claim.amount} max={claim.amount} currency={claim.currency} tone={refused ? "owed" : "paid"} label={t("claims.amountPaid")} />
        <p className="mx-auto min-h-10 max-w-xs text-balance text-sm text-muted-foreground" aria-live="polite">{hint}</p>
      </div>
      <div className={waiting ? "mt-3 grid grid-cols-2 gap-2" : "mt-3 grid gap-2"}>
        {waiting ? <Button variant="outline" className="min-h-12" onClick={() => { withdrawing.current = true; setLeaving(true); }}>{t("claims.withdraw")}</Button> : null}
        <Button className="min-h-12" onClick={() => setLeaving(true)}>{t("claims.done")}</Button>
      </div>
    </SlipStage>
  );
}
