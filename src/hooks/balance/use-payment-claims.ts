import { useCallback, useEffect, useMemo } from "react";
import { useGetIdentity } from "@refinedev/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { gooeyToast as toast } from "goey-toast";
import { claimsBetween } from "@/components/debts/claims/claim-rules";
import type { ClaimableItem, PaymentClaim } from "@/components/debts/claims/types";
import { useUndoManager } from "@/contexts/undo-manager";
import { trackEvent } from "@/lib/analytics/track";
import { formatCurrency } from "@/lib/locale-utils";
import { dispatchSettlementEvent, onSettlementEvent, trackSettlementCompleted } from "@/lib/settlement-events";
import type { Profile } from "@/modules/profile/types";
import { supabaseClient } from "@/utility/supabaseClient";

const KEY = "debt-claims";
const RECENT_DAYS = 14;
const COLUMNS =
  "*, debtor:profiles!debt_claims_debtor_id_fkey(full_name, avatar_url), creditor:profiles!debt_claims_creditor_id_fkey(full_name, avatar_url)";

interface ClaimRow extends Omit<PaymentClaim, "from_id" | "from_name" | "from_avatar" | "to_id" | "to_name" | "to_avatar"> {
  debtor_id: string;
  creditor_id: string;
  debtor: { full_name: string | null; avatar_url: string | null } | null;
  creditor: { full_name: string | null; avatar_url: string | null } | null;
}

const toClaim = ({ debtor_id, creditor_id, debtor, creditor, ...row }: ClaimRow): PaymentClaim => ({
  ...row,
  amount: Number(row.amount),
  offset_amount: Number(row.offset_amount),
  received: row.received === null ? null : Number(row.received),
  items: row.items.map((item) => ({ ...item, amount: Number(item.amount) })),
  from_id: debtor_id,
  from_name: debtor?.full_name ?? "",
  from_avatar: debtor?.avatar_url ?? null,
  to_id: creditor_id,
  to_name: creditor?.full_name ?? "",
  to_avatar: creditor?.avatar_url ?? null,
});

async function loadClaims(): Promise<PaymentClaim[]> {
  const since = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabaseClient
    .from("debt_claims")
    .select(COLUMNS)
    .or(`status.eq.waiting,answered_at.gte.${since}`)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data as unknown as ClaimRow[]).map(toClaim);
}

async function call<T = { success: boolean; status?: string }>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabaseClient.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export interface Claimable {
  items: ClaimableItem[];
  /** Per currency: what they owe me back. */
  offsets: Record<string, number>;
}

export async function loadClaimable(creditorId: string, groupId?: string, offset = true): Promise<Claimable> {
  const data = await call<Claimable>("get_debt_claimable", {
    p_creditor_id: creditorId,
    p_group_id: groupId ?? null,
    p_offset: offset,
  });
  return {
    items: data.items.map((item) => ({ ...item, amount: Number(item.amount) })),
    offsets: Object.fromEntries(Object.entries(data.offsets).map(([currency, sum]) => [currency, Number(sum)])),
  };
}

export interface ReportClaimArgs {
  creditorId: string;
  creditorName: string;
  splitIds: string[];
  currency: string;
  /** Leave out to report everything that is picked. */
  amount?: number;
  groupId?: string;
  offset: boolean;
  note?: string;
  /** Same id on a retry, so a lost reply never reports twice. */
  requestId: string;
}

/** Payments that were reported and what became of them, for both sides. */
export function usePaymentClaims() {
  const { t } = useTranslation();
  const { registerUndo } = useUndoManager();
  const { data: identity } = useGetIdentity<Profile>();
  const queryClient = useQueryClient();
  const me = identity?.id ?? "";

  const { data } = useQuery({
    queryKey: [KEY, me],
    queryFn: loadClaims,
    enabled: !!me,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: "always",
  });

  const changed = useCallback(() => {
    dispatchSettlementEvent();
    return queryClient.invalidateQueries({ queryKey: [KEY] });
  }, [queryClient]);

  /** Runs one action; on failure says so and leaves everything as it was. */
  const attempt = useCallback(
    async (action: () => Promise<{ success: boolean }>): Promise<boolean> => {
      try {
        const result = await action();
        await changed();
        if (!result.success) toast.info(t("claims.alreadyAnswered"));
        return result.success;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        toast.error(t("claims.failed", { message }));
        trackEvent({
          eventName: "payment_record_failed",
          flowName: "debt-settle",
          stepName: "failed",
          properties: { reason: message.slice(0, 120) },
        });
        return false;
      }
    },
    [changed, t],
  );

  const report = useCallback(
    async (args: ReportClaimArgs) => {
      let nothingDue = false;
      const sent = await attempt(async () => {
        const result = await call<{ success: boolean; nothing_due?: boolean; remaining?: number; items?: number }>("report_debt_claim", {
          p_creditor_id: args.creditorId,
          p_split_ids: args.splitIds,
          p_currency: args.currency,
          p_amount: args.amount ?? null,
          p_group_id: args.groupId ?? null,
          p_offset: args.offset,
          p_note: args.note || null,
          p_request_id: args.requestId,
        });
        nothingDue = !!result.nothing_due;
        if (!nothingDue) {
          trackEvent({
            eventName: "debt_paid_reported",
            counterpartyUserId: args.creditorId,
            flowName: "debt-settle",
            stepName: "reported",
            properties: { is_partial: Number(result.remaining) > 0, split_count: result.items },
          });
        }
        return result;
      });
      if (nothingDue) toast.info(t("debts.paidNothingDue"));
      return sent && !nothingDue;
    },
    [attempt, t],
  );

  const undo = useCallback(
    (claim: PaymentClaim) => attempt(() => call("undo_debt_claim_answer", { p_claim_id: claim.id })),
    [attempt],
  );

  /** `received` 0 means the money has not arrived. */
  const answer = useCallback(
    async (claim: PaymentClaim, received: number) => {
      const full = received >= claim.amount;
      const done = await attempt(() => call("answer_debt_claim", { p_claim_id: claim.id, p_received: full ? null : received }));
      if (done && received > 0) trackSettlementCompleted({ split_count: claim.items.length, settlement_type: "creditor_confirmed", is_partial: !full });
      return done;
    },
    [attempt],
  );

  const answerText = useCallback(
    (claim: PaymentClaim, received: number) =>
      received > 0
        ? t("claims.answeredReceived", { amount: formatCurrency(received, claim.currency), name: claim.from_name })
        : t("claims.answeredNotReceived", { name: claim.from_name }),
    [t],
  );

  const offerUndo = useCallback(
    (claim: PaymentClaim, received: number) =>
      registerUndo({
        key: `claim:${claim.id}`,
        actionType: "update",
        message: answerText(claim, received),
        undoFn: async () => void (await undo(claim)),
      }),
    [registerUndo, answerText, undo],
  );

  const withdraw = useCallback(
    async (claim: PaymentClaim) => {
      const done = await attempt(() => call("withdraw_debt_claim", { p_claim_id: claim.id }));
      if (!done) return;
      trackEvent({ eventName: "debt_paid_undone", counterpartyUserId: claim.to_id, flowName: "debt-settle", stepName: "undone" });
      toast.info(t("claims.withdrawn"));
    },
    [attempt, t],
  );

  const nudge = useCallback(
    async (claim: PaymentClaim) => {
      const done = await attempt(async () => {
        const result = await call<{ success: boolean }>("remind_debt_claim", { p_claim_id: claim.id });
        return result;
      });
      if (done) toast.success(t("claims.nudged", { name: claim.to_name }));
    },
    [attempt, t],
  );

  return useMemo(() => {
    const claims = data ?? [];
    const waitingBySplit: Record<string, number> = {};
    for (const claim of claims) {
      if (claim.status !== "waiting") continue;
      for (const item of claim.items) waitingBySplit[item.split_id] = (waitingBySplit[item.split_id] ?? 0) + item.amount;
    }
    return {
      claims,
      waitingBySplit,
      incoming: claims.filter((claim) => claim.to_id === me && claim.status === "waiting").reverse(),
      outgoing: claims.filter((claim) => claim.from_id === me),
      claimsWith: (person: string) => claimsBetween(claims, me, person),
      report,
      answer,
      answerText,
      offerUndo,
      undo,
      withdraw,
      nudge,
    };
  }, [data, me, report, answer, answerText, offerUndo, undo, withdraw, nudge]);
}

/** Mounted once: hears about new reports and answers while the app is open. */
export function usePaymentClaimsLive() {
  const { data: identity } = useGetIdentity<Profile>();
  const queryClient = useQueryClient();
  const me = identity?.id;

  // An admin settling, an undo or an answer elsewhere can close or reopen a claim
  useEffect(() => onSettlementEvent(() => void queryClient.invalidateQueries({ queryKey: [KEY] })), [queryClient]);

  useEffect(() => {
    if (!me) return;
    const refresh = () => dispatchSettlementEvent();
    const on = { event: "*", schema: "public", table: "debt_claims" } as const;
    const channel = supabaseClient
      .channel(`debt-claims:${me}`)
      .on("postgres_changes", { ...on, filter: `creditor_id=eq.${me}` }, refresh)
      .on("postgres_changes", { ...on, filter: `debtor_id=eq.${me}` }, refresh)
      .subscribe();
    return () => {
      void supabaseClient.removeChannel(channel);
    };
  }, [me]);
}
