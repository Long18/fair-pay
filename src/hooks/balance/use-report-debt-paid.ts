import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { gooeyToast as toast } from "goey-toast";
import { useUndoManager } from "@/contexts/undo-manager";
import { journeyTracking } from "@/lib/journey-tracking";
import { formatCurrency } from "@/lib/locale-utils";
import { dispatchSettlementEvent, trackSettlementCompleted } from "@/lib/settlement-events";
import { supabaseClient } from "@/utility/supabaseClient";

export interface ReportDebtPaidArgs {
  creditorId: string;
  creditorName?: string;
  /** Leave out to pay everything that is still owed. */
  amount?: number;
  groupId?: string;
  splitIds?: string[];
  method?: string;
  note?: string;
  /** YYYY-MM-DD */
  paidOn?: string;
}

export interface ReportDebtPaidResult {
  success: boolean;
  amount: number;
  remaining: number;
  nothingDue: boolean;
}

const FAILED: ReportDebtPaidResult = { success: false, amount: 0, remaining: 0, nothingDue: false };

/**
 * The debtor says "I paid" once. The debt closes right away, the creditor gets
 * one notification and has nothing to confirm.
 */
export function useReportDebtPaid() {
  const { t } = useTranslation();
  const { registerUndo } = useUndoManager();
  const [isReporting, setIsReporting] = useState(false);
  const inFlightRef = useRef(false);
  /** Reused when the same payment is retried, so a lost reply never records it twice. */
  const pendingRef = useRef<{ key: string; requestId: string } | null>(null);

  const reportPaid = useCallback(
    async (args: ReportDebtPaidArgs, onChanged?: () => void): Promise<ReportDebtPaidResult> => {
      if (inFlightRef.current) return FAILED;
      inFlightRef.current = true;
      setIsReporting(true);

      const key = JSON.stringify(args);
      if (pendingRef.current?.key !== key) {
        pendingRef.current = { key, requestId: crypto.randomUUID() };
      }

      try {
        const { data, error } = await supabaseClient.rpc("report_debt_paid", {
          p_creditor_id: args.creditorId,
          p_amount: args.amount ?? null,
          p_group_id: args.groupId ?? null,
          p_split_ids: args.splitIds ?? null,
          p_method: args.method ?? "manual",
          p_note: args.note || null,
          p_paid_on: args.paidOn ?? null,
          p_request_id: pendingRef.current.requestId,
        });
        if (error) throw new Error(error.message);
        pendingRef.current = null;

        const amount = Number(data?.amount) || 0;
        const remaining = Number(data?.remaining) || 0;
        const settlementId = data?.settlement_id as string;

        dispatchSettlementEvent();
        onChanged?.();

        if (data?.nothing_due) {
          toast.info(t("debts.paidNothingDue", "You have nothing left to pay here."));
          return { success: true, amount: 0, remaining: 0, nothingDue: true };
        }

        trackSettlementCompleted({ split_count: data?.splits_updated, settlement_type: "debtor_reported" });
        journeyTracking.trackEvent({
          event_name: "debt_paid_reported",
          event_category: "debt",
          page_path: window.location.pathname,
          flow_name: "debt-settle",
          step_name: "reported",
          properties: { is_partial: remaining > 0, split_count: data?.splits_updated },
        });

        registerUndo({
          key: `debt-paid:${settlementId}`,
          actionType: "update",
          message: t("debts.paidReported", {
            amount: data?.currency ? formatCurrency(amount, data.currency) : "",
            name: args.creditorName || t("debts.theCreditor", "the person you owe"),
            defaultValue: "Marked {{amount}} as paid. {{name}} has been told.",
          }),
          undoFn: async () => {
            const { error: undoError } = await supabaseClient.rpc("undo_debt_paid", {
              p_settlement_id: settlementId,
            });
            if (undoError) throw new Error(undoError.message);
            journeyTracking.trackEvent({
              event_name: "debt_paid_undone",
              event_category: "debt",
              page_path: window.location.pathname,
              flow_name: "debt-settle",
              step_name: "undone",
            });
            dispatchSettlementEvent();
            onChanged?.();
          },
        });

        return { success: true, amount, remaining, nothingDue: false };
      } catch (err) {
        const message = err instanceof Error ? err.message : t("common.unknownError", "Unknown error");
        toast.error(t("debts.paidReportFailed", "Could not mark this as paid: {{message}}", { message }));
        journeyTracking.trackEvent({
          event_name: "payment_record_failed",
          event_category: "debt",
          page_path: window.location.pathname,
          flow_name: "debt-settle",
          step_name: "failed",
          properties: { reason: message.slice(0, 120) },
        });
        return FAILED;
      } finally {
        inFlightRef.current = false;
        setIsReporting(false);
      }
    },
    [registerUndo, t],
  );

  return { reportPaid, isReporting };
}
