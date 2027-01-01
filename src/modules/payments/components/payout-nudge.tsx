import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gooeyToast as toast } from "goey-toast";
import { Button } from "@/components/ui/button";
import { BellIcon, CheckCircle2Icon, SendIcon } from "@/components/ui/icons";
import { useHaptics } from "@/hooks/use-haptics";
import { cn } from "@/lib/utils";
import { supabaseClient } from "@/utility/supabaseClient";
import { PayPointer } from "./pay-pointer";

/** The server allows one per person in this time. */
const AGAIN_MS = 3 * 24 * 60 * 60 * 1000;
const noop = () => {};

async function loadNudged(payeeId: string): Promise<boolean> {
  const { data, error } = await supabaseClient.from("payout_nudges" as never).select("sent_at").eq("payee_id", payeeId).maybeSingle();
  if (error) throw new Error(error.message);
  const sentAt = (data as { sent_at: string } | null)?.sent_at;
  return !!sentAt && Date.now() - Date.parse(sentAt) < AGAIN_MS;
}

interface PayoutNudgeProps {
  payeeId: string;
  payeeName: string;
  /** Signed out: nothing is sent from here, they get a message to send themselves. */
  guest?: boolean;
  /** The receipt looks over the button, where the page has no other one. */
  peek?: boolean;
  className?: string;
}

/** Stands where the pay button would be while the payee has nowhere to receive money. */
export function PayoutNudge({ payeeId, payeeName: name, guest = false, peek = false, className }: PayoutNudgeProps) {
  const { t } = useTranslation();
  const { tap, success } = useHaptics();
  const queryClient = useQueryClient();
  const key = ["payout-nudge", payeeId];
  const { data: nudged = false, isLoading } = useQuery({ queryKey: key, queryFn: () => loadNudged(payeeId), enabled: !guest });

  const nudge = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabaseClient.rpc("nudge_payout_account" as never, { p_payee_id: payeeId } as never);
      if (error) throw new Error(error.message);
      return data as { success: boolean; reason?: "has_account" | "muted" | "too_soon" };
    },
    onSuccess: ({ success: sent, reason }) => {
      if (reason === "has_account") return void queryClient.invalidateQueries({ queryKey: ["pay-ways"] });
      if (reason === "muted") return void toast.info(t("payments.here.nudgeMuted", { name }));
      if (sent) success();
      queryClient.setQueryData(key, true);
    },
    onError: () => void toast.error(t("payments.here.nudgeFailed")),
  });

  const ask = async () => {
    const message = { text: t("payments.here.askText", { name }), url: `${window.location.origin}/settings/momo` };
    try {
      if (navigator.share) return await navigator.share(message);
      await navigator.clipboard.writeText(`${message.text} ${message.url}`);
      toast.success(t("payments.here.askCopied", { name }));
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error(t("payments.here.askFailed"));
    }
  };

  const Icon = guest ? SendIcon : nudged ? CheckCircle2Icon : BellIcon;
  return (
    <div className={cn("text-left", className)}>
      {peek ? <PayPointer text="" done={nudged} quiet onTap={noop} /> : null}
      <Button
        variant="outline"
        className={cn("h-14 w-full justify-start gap-3 rounded-2xl bg-card px-4 disabled:opacity-100", isLoading && "invisible")}
        disabled={nudged || nudge.isPending}
        onClick={() => { tap(); if (guest) void ask(); else nudge.mutate(); }}
      >
        <Icon className={cn("size-6", nudged && "text-semantic-positive")} />
        <span className="min-w-0 flex-1 text-left leading-tight" aria-live="polite">
          <span className="block truncate text-base font-bold">{t(guest ? "payments.here.ask" : nudged ? "payments.here.nudged" : "payments.here.nudge", { name })}</span>
          <span className="block truncate text-[13px] font-medium text-muted-foreground">{t(nudged ? "payments.here.nudgedNext" : "payments.here.none", { name })}</span>
        </span>
      </Button>
    </div>
  );
}
