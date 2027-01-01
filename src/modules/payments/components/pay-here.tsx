import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, useAnimationControls } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ChevronRightIcon, QrCodeIcon } from "@/components/ui/icons";
import { usePayWays } from "@/hooks/payment/use-pay-ways";
import { useHaptics } from "@/hooks/use-haptics";
import { trackEvent } from "@/lib/analytics/track";
import { getBankByCode } from "@/lib/vietqr";
import { cn } from "@/lib/utils";
import { cueUsed, needsCue } from "./pay-cue";
import { PayPointer } from "./pay-pointer";
import { SepayPaymentDialog } from "./sepay-payment-dialog";
import { PaySheet, type PayMethod, type PayPerson } from "./pay-sheet";

interface PayHereProps {
  payeeId: string;
  payeeName: string;
  creditorName: string;
  amount: number;
  currency: string;
  note: string;
  onTransferred?: () => void;
  /** Signed out: the link is all we know, so the account comes with the expense and the sheet asks who they are. */
  guest?: { expenseId: string; people: PayPerson[] };
  /** Offer SePay when the payee has it: it sees the transfer by itself, so no slip is needed. */
  sepay?: { type: "DEBT" | "EXPENSE"; id: string; onPaid: () => void };
  /** For a page that already shows the receipt: told when it stands here instead. */
  onShow?: (here: boolean) => void;
  className?: string;
}

/** The one place to pay someone. Says so itself, until the person has found it. */
export function PayHere({ payeeId, payeeName: knownName, creditorName, amount, currency, note, onTransferred, guest, sepay, onShow, className }: PayHereProps) {
  const { t } = useTranslation();
  const { tap } = useHaptics();
  const { bank, momo, hasSepay, payeeName: collector, ready, failed } = usePayWays(payeeId, guest?.expenseId);
  const payeeName = collector ?? knownName;
  const hasBank = !!bank, hasMomo = !!momo, canSepay = !!sepay && hasSepay;
  const canPay = hasBank || hasMomo || canSepay;
  const [open, setOpen] = useState(false);
  const [sepayOpen, setSepayOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [quiet] = useState(() => !needsCue());
  const [started, setStarted] = useState(false);
  const onStart = useCallback(() => setStarted(true), []);
  const press = useAnimationControls();
  const onTap = useCallback(() => void press.start({ scale: [1, 0.975, 1], transition: { duration: 0.26 } }), [press]);

  const pointer = !quiet || !onShow;
  const here = started && ready && !quiet && canPay;
  useEffect(() => {
    onShow?.(here);
    return () => onShow?.(false);
  }, [here, onShow]);

  // Holds the place, so nothing below jumps when the answer arrives
  if (!ready) return <div aria-hidden className={cn(!pointer ? "h-14" : quiet ? "h-[5.75rem]" : "h-[8.25rem]", className)} />;

  const methods: PayMethod[] = [...(hasBank ? ["bank" as const] : []), ...(hasMomo ? ["momo" as const] : [])];
  if (!canPay) {
    // Not knowing is not the same as the payee having no account
    if (failed) return null;
    return <p className={cn("mb-1 mt-2 text-pretty text-sm text-muted-foreground", className)}>{t(guest ? "payments.here.noneGuest" : "payments.here.none", { name: payeeName })}</p>;
  }
  const bankName = (bank?.bank && getBankByCode(bank.bank)?.shortName) || bank?.bank || "";
  const names = [...methods.map((method) => (method === "bank" ? bankName : "MoMo")), ...(canSepay ? ["SePay"] : [])];
  const ways = names.length > 1 ? `${names.slice(0, -1).join(", ")} ${t("payments.here.or")} ${names.at(-1)}` : names[0];

  return (
    <div className={cn("text-left", className)}>
      {pointer ? <PayPointer text={t("payments.here.cue")} done={done} quiet={quiet} onTap={onTap} onStart={onStart} /> : null}
      <motion.div animate={press}>
        <Button
          className="h-14 w-full justify-start gap-3 rounded-2xl px-4"
          onClick={() => {
            tap();
            cueUsed();
            setDone(true);
            if (methods.length) setOpen(true);
            else setSepayOpen(true);
            trackEvent({ eventName: "payment_qr_opened", flowName: "payment", stepName: "qr_opened", properties: { payee_id: payeeId, amount, is_configured: true, methods: ways } });
          }}
        >
          <QrCodeIcon className="size-6" />
          <span className="min-w-0 flex-1 text-left leading-tight">
            <span className="block truncate text-base font-bold">{t("payments.here.button", { name: payeeName })}</span>
            <span className="block truncate text-[13px] font-medium opacity-85">{t("payments.here.ways", { ways })}</span>
          </span>
          <ChevronRightIcon className="size-5" />
        </Button>
      </motion.div>
      <PaySheet open={open} onOpenChange={setOpen} methods={methods} bank={bank} momo={momo} amount={amount} currency={currency} payeeName={payeeName} creditorName={creditorName} note={note} onTransferred={onTransferred} guest={guest} onSepay={canSepay ? () => { setOpen(false); setSepayOpen(true); } : undefined} />
      {canSepay ? (
        <SepayPaymentDialog open={sepayOpen} onOpenChange={setSepayOpen} payeeId={payeeId} payeeName={payeeName} amount={amount} currency={currency} sourceType={sepay.type} sourceId={sepay.id} description={note} onPaymentComplete={sepay.onPaid} />
      ) : null}
    </div>
  );
}
