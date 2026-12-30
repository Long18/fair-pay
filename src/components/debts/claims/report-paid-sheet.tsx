import { useMemo, useRef, useState } from "react";
import { useGetIdentity } from "@refinedev/core";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Loader2Icon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { usePaymentClaims, type Claimable } from "@/hooks/balance/use-payment-claims";
import { formatCurrency } from "@/lib/locale-utils";
import type { Profile } from "@/modules/profile/types";
import { useCreditor } from "./use-creditor";
import type { ReportRequest } from "./claim-events";
import { foldRows, REST_ROW, slipSeed } from "./claim-rules";
import { SlipAmount } from "./slip/slip-amount";
import { SlipStage, type SlipExit } from "./slip/slip-stage";
import { TornSlip, type SlipHandle } from "./slip/torn-slip";

interface Props {
  request: ReportRequest;
  claimable: Claimable;
  onClose: () => void;
}

/** The debt is a torn sheet. The debtor stitches as far as they have paid and hands it over. */
export function ReportPaidSheet({ request, claimable, onClose }: Props) {
  const { t } = useTranslation();
  const { data: me } = useGetIdentity<Profile>();
  const { report } = usePaymentClaims();
  const creditor = useCreditor(request.creditorId, request.creditorName);
  const name = creditor.name || t("debts.theCreditor");
  const currency = request.currency ?? (claimable.items.find((item) => request.splitIds?.includes(item.split_id)) ?? claimable.items[0]).currency;
  // Picked items first, so none of them hides in the folded row
  const items = useMemo(() => {
    const all = claimable.items.filter((item) => item.currency === currency && (!request.only || request.splitIds?.includes(item.split_id)));
    const picked = request.splitIds;
    return picked ? [...all.filter((i) => picked.includes(i.split_id)), ...all.filter((i) => !picked.includes(i.split_id))] : all;
  }, [claimable, currency, request.only, request.splitIds]);
  const [out, setOut] = useState<ReadonlySet<string>>(
    () => new Set(request.splitIds ? items.filter((item) => !request.splitIds!.includes(item.split_id)).map((item) => item.split_id) : []),
  );
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [leaving, setLeaving] = useState<SlipExit>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const slip = useRef<SlipHandle>(null);

  const rows = useMemo(
    () => foldRows(items.map((item) => ({ id: item.split_id, label: item.description, amount: item.amount, out: out.has(item.split_id) })), t),
    [items, out, t],
  );
  const inside = items.filter((item) => !out.has(item.split_id));
  const total = rows.reduce((sum, row) => sum + (row.out ? 0 : row.amount), 0);
  const money = (value: number) => formatCurrency(value, currency);
  const squared = claimable.offsets[currency] ?? 0;

  const toggle = (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row || sending || (!row.out && rows.filter((r) => !r.out).length === 1)) return;
    const shown = new Set(rows.map((r) => r.id));
    const ids = id === REST_ROW ? items.filter((item) => !shown.has(item.split_id)).map((item) => item.split_id) : [id];
    setOut((old) => {
      const next = new Set(old);
      for (const each of ids) if (row.out) next.delete(each); else next.add(each);
      return next;
    });
    setAmount(0);
  };

  const send = async () => {
    setSending(true);
    const sent = await report({
      creditorId: request.creditorId,
      creditorName: name,
      splitIds: inside.map((item) => item.split_id),
      currency,
      amount: amount < total ? amount : undefined,
      groupId: request.groupId,
      offset: request.offset ?? true,
      note: note.trim(),
      requestId,
    });
    setSending(false);
    if (!sent) return;
    setLeaving("sent");
    request.onSent?.();
  };

  const hint = !amount
    ? [t("claims.stitchHint"), rows.length > 1 && t("claims.dropHint"), squared > 0 && t("claims.squared", { amount: money(squared), name })].filter(Boolean).join(" ")
    : amount < total
      ? t("claims.leftOver", { amount: money(total - amount), name })
      : t("claims.untilConfirmed", { name });

  return (
    <SlipStage
      title={t("claims.payTitle", { name })}
      arrives="here"
      leaving={leaving}
      onClose={() => { if (!sending) setLeaving("back"); }}
      onLeft={onClose}
      slip={
        <TornSlip
          ref={slip}
          seed={slipSeed(me?.id ?? "", request.creditorId)}
          currency={currency}
          items={rows}
          left={{ name: me?.full_name ?? "", avatar: me?.avatar_url }}
          right={{ name, avatar: creditor.avatar }}
          mode="stitch"
          value={amount}
          onChange={setAmount}
          onToggle={toggle}
          locked={sending || !!leaving}
          label={t("claims.amountPaid")}
        />
      }
    >
      <div className="text-center">
        <p className="text-sm font-medium text-muted-foreground">{amount ? t("claims.youPaid") : t("claims.youStillOwe", { name })}</p>
        <SlipAmount value={amount || total} max={total} currency={currency} tone={amount ? "paid" : "owed"} onChange={sending ? undefined : setAmount} label={t("claims.amountPaid")} />
        <p className="mx-auto min-h-10 max-w-xs text-balance text-sm text-muted-foreground" aria-live="polite">{hint}</p>
      </div>
      <div className="mt-3 space-y-2">
        <Input aria-label={t("claims.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={t("claims.notePlaceholder")} className="h-11" />
        {amount ? (
          <Button className="min-h-12 w-full text-base" disabled={sending || !!leaving} onClick={() => void send()}>
            {sending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            <span className="truncate">{t("claims.send", { name })}</span>
          </Button>
        ) : (
          <Button className="min-h-12 w-full text-base" onClick={() => slip.current?.fill()}>{t("claims.paidAll")}</Button>
        )}
      </div>
    </SlipStage>
  );
}
