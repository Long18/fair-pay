import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { gooeyToast as toast } from "goey-toast";
import { journeyTracking } from "@/lib/journey-tracking";
import { supabaseClient } from "@/utility/supabaseClient";

/** Creditor sends one gentle reminder. The server allows one per person every 3 days. */
export function useDebtReminder() {
  const { t, i18n } = useTranslation();
  const [isReminding, setIsReminding] = useState(false);

  const remind = useCallback(
    async (debtorId: string, debtorName: string) => {
      setIsReminding(true);
      try {
        const { data, error } = await supabaseClient.rpc("send_debt_reminder", { p_debtor_id: debtorId });
        if (error) throw new Error(error.message);

        if (!data?.success) {
          journeyTracking.trackEvent({
            event_name: "debt_reminder_blocked",
            event_category: "debt",
            page_path: window.location.pathname,
            flow_name: "debt-settle",
            step_name: "reminded",
            properties: { reason: "too_soon" },
          });
          toast.info(
            t("debts.reminderTooSoon", "You reminded {{name}} recently. You can remind them again on {{date}}.", {
              name: debtorName,
              date: new Date(data?.next_at).toLocaleDateString(i18n.language),
            }),
          );
          return;
        }
        journeyTracking.trackEvent({
          event_name: "debt_reminder_sent",
          event_category: "debt",
          page_path: window.location.pathname,
          flow_name: "debt-settle",
          step_name: "reminded",
        });
        toast.success(t("debts.reminderSent", "Sent {{name}} a gentle reminder.", { name: debtorName }));
      } catch (err) {
        toast.error(
          t("debts.reminderFailed", "Could not send the reminder: {{message}}", {
            message: err instanceof Error ? err.message : "",
          }),
        );
      } finally {
        setIsReminding(false);
      }
    },
    [i18n.language, t],
  );

  return { remind, isReminding };
}
