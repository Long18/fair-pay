import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/locale-utils";
import { claimRows, claimTime, slipSeed } from "./claim-rules";
import { SlipAmount } from "./slip/slip-amount";
import { SlipStage } from "./slip/slip-stage";
import { TornSlip, type SlipHandle } from "./slip/torn-slip";
import type { PaymentClaim } from "./types";

type Answer = "full" | "part" | "none";
/** How long the result stays before the slip leaves. */
const STAY: Record<Answer, number> = { full: 1700, part: 1100, none: 1200 };

interface Props {
  claim: PaymentClaim;
  position: number;
  count: number;
  /** The answer just given to the person before, still open to undo. */
  previous?: { text: string; undo: () => void } | null;
  /** Saves the answer; false when it could not be saved. */
  onAnswer: (received: number) => Promise<boolean>;
  onDone: (received: number) => void;
  onLater: () => void;
}

/** Opens by itself for the creditor. Closing it means "later": nothing changes. */
export function ConfirmReceivedSheet({ claim, position, count, previous, onAnswer, onDone, onLater }: Props) {
  const { t } = useTranslation();
  const [received, setReceived] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [saved, setSaved] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const slip = useRef<SlipHandle>(null);
  const items = useMemo(() => claimRows(claim, t), [claim, t]);
  const money = (value: number) => formatCurrency(value, claim.currency);
  const name = claim.from_name;

  const give = async (kind: Answer) => {
    if (answer) return;
    setAnswer(kind);
    if (kind === "none") setReceived(0);
    const done = await onAnswer(kind === "none" ? 0 : kind === "full" ? claim.amount : received);
    if (done) setSaved(true);
    else { setAnswer(null); setReceived(0); }
  };
  useEffect(() => {
    if (!answer || !saved) return;
    const timer = setTimeout(() => setLeaving(true), STAY[answer]);
    return () => clearTimeout(timer);
  }, [answer, saved]);

  const hint = answer === "none"
    ? t("claims.debtorWillKnow", { name })
    : received >= claim.amount
      ? t("claims.receivedAll", { name })
      : received
        ? t("claims.stillMissing", { amount: money(claim.amount - received) })
        : [
            t("claims.sealHint"),
            t("claims.reportedAt", { time: claimTime(claim.created_at, t) }),
            claim.offset_amount > 0 && t("claims.squaredForCreditor", { amount: money(claim.offset_amount), name }),
            claim.note && t("claims.withNote", { note: claim.note }),
          ].filter(Boolean).join(" ");

  return (
    <SlipStage
      title={count > 1 ? `${t("claims.gotMoney")} ${position}/${count}` : t("claims.gotMoney")}
      arrives="above"
      leaving={leaving ? "back" : null}
      onClose={() => { if (!answer || saved) setLeaving(true); }}
      onLeft={() => { if (saved) onDone(answer === "none" ? 0 : answer === "full" ? claim.amount : received); else onLater(); }}
      behind={count - position}
      top={previous ? (
        <p className="flex items-center justify-between gap-3 text-xs text-muted-foreground" aria-live="polite">
          <span>{previous.text}</span>
          <button type="button" onClick={previous.undo} disabled={!!answer} className="min-h-10 shrink-0 cursor-pointer font-medium text-foreground underline underline-offset-4">{t("buttons.undo")}</button>
        </p>
      ) : null}
      slip={
        <TornSlip
          ref={slip}
          seed={slipSeed(claim.from_id, claim.to_id)}
          currency={claim.currency}
          items={items}
          left={{ name, avatar: claim.from_avatar }}
          right={{ name: claim.to_name, avatar: claim.to_avatar }}
          mode="seal"
          value={received}
          onChange={setReceived}
          onFull={() => void give("full")}
          locked={!!answer}
          torn={answer === "none"}
          label={t("claims.amountReceived")}
        />
      }
    >
      <div className="text-center">
        <p className="text-sm font-medium text-muted-foreground">{answer === "none" ? t("claims.youDidNotReceive") : received ? t("claims.youReceived") : t("claims.saysPaid", { name })}</p>
        <SlipAmount value={received || claim.amount} max={claim.amount} currency={claim.currency} tone={answer === "none" ? "owed" : "paid"} onChange={answer ? undefined : setReceived} label={t("claims.amountReceived")} />
        <p className="mx-auto min-h-10 max-w-xs text-balance text-sm text-muted-foreground" aria-live="polite">{hint}</p>
      </div>
      <div className={answer ? "invisible mt-3 grid grid-cols-2 gap-2" : "mt-3 grid grid-cols-2 gap-2"}>
        <Button variant="outline" className="min-h-12" onClick={() => void give("none")}>{t("claims.notReceived")}</Button>
        {received && received < claim.amount ? (
          <Button className="min-h-12" onClick={() => void give("part")}>{t("claims.onlyReceived", { amount: money(received) })}</Button>
        ) : (
          <Button className="min-h-12" onClick={() => slip.current?.fill()}>{t("claims.receivedFull")}</Button>
        )}
      </div>
    </SlipStage>
  );
}
