import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { gooeyToast as toast } from "goey-toast";
import { HeaderPeek } from "@/components/brand/paper";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { CheckCircle2Icon, CopyIcon } from "@/components/ui/icons";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHaptics } from "@/hooks/use-haptics";
import { formatCurrency } from "@/lib/locale-utils";
import { cn } from "@/lib/utils";
import { createVietQRConfig, formatTransferDescription, generatePaymentReference, generateVietQRUrl, getBankByCode } from "@/lib/vietqr";
import type { BankInfo, MomoInfo } from "@/types/user-settings";

export type PayMethod = "bank" | "momo";
/** Someone who still owes on the expense, for a visitor who is not signed in. */
export type PayPerson = { id: string; name: string; amount: number };

/** Banks drop accents from a transfer message, so send it without them. */
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");

interface PaySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  methods: PayMethod[];
  bank: BankInfo | null;
  momo: MomoInfo | null;
  amount: number;
  currency: string;
  /** Who the money goes to. */
  payeeName: string;
  /** Who it is owed to: they confirm it. Usually the same person. */
  creditorName: string;
  note: string;
  /** The money is sent: open the slip that tells the creditor. */
  onTransferred?: () => void;
  guest?: { expenseId: string; people: PayPerson[] };
  onSepay?: () => void;
}

/** Everything needed to send the money, in one place: the code, the numbers to copy, and the step after. */
export function PaySheet({ open, onOpenChange, methods, bank, momo, amount: owed, currency, payeeName, creditorName, note, onTransferred, guest, onSepay }: PaySheetProps) {
  const { t } = useTranslation();
  const { tap, success } = useHaptics();
  const [picked, setPicked] = useState<PayMethod>(methods[0]);
  const method = methods.includes(picked) ? picked : methods[0];
  const bankName = (bank?.bank && getBankByCode(bank.bank)?.shortName) || bank?.bank || "";
  const people = guest?.people ?? [];
  const [whoId, setWhoId] = useState<string | null>(null);
  const who = people.length === 1 ? people[0] : people.find((person) => person.id === whoId);
  // Nobody picked yet: the amount is only certain when everyone owes the same
  const amount = !guest ? owed : who?.amount ?? (people.every((person) => person.amount === people[0].amount) ? people[0]?.amount ?? 0 : 0);
  const reference = useMemo(() => (open ? generatePaymentReference() : ""), [open]);
  const message = open ? formatTransferDescription(reference, who ? `${plain(who.name)} ${note}` : note) : "";
  const qr = useMemo(() => {
    if (method === "momo") return momo?.qrCodeImageUrl ?? null;
    if (!bank?.bank || !bank.account || !bank.accountName) return null;
    try {
      const config = createVietQRConfig({ bankCode: bank.bank, accountNo: bank.account, accountName: bank.accountName });
      return config && generateVietQRUrl(config, { amount: Math.round(amount), addInfo: message });
    } catch {
      return null;
    }
  }, [method, bank, momo, amount, message]);

  const copy = async (value: string) => {
    tap();
    try {
      await navigator.clipboard.writeText(value);
      success();
      toast.success(t("payments.here.copied"));
    } catch {
      toast.error(t("payments.here.copyFailed"));
    }
  };
  const amountRow = amount > 0 ? [{ label: t("payments.here.amount"), value: String(Math.round(amount)), shown: formatCurrency(amount, currency) }] : [];
  const rows: { label: string; value: string; hint?: string; shown?: string }[] = method === "bank"
    ? [
        { label: bankName, value: bank?.account ?? "", hint: bank?.accountName },
        ...amountRow,
        { label: t("payments.here.message"), value: message },
      ]
    : [
        { label: "MoMo", value: momo?.phone ?? "", hint: momo?.accountName },
        ...amountRow,
      ];

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      className="sm:max-w-md"
      title={t("payments.here.title", { name: payeeName })}
      description={payeeName === creditorName ? undefined : t("payments.here.onBehalf", { payee: payeeName, name: creditorName })}
      footer={
        <div className="w-full">
          {guest ? (
            <Button asChild variant="outline" className="h-12 w-full rounded-xl text-base">
              <Link to={`/login?to=${encodeURIComponent(`/expenses/show/${guest.expenseId}`)}`} onClick={() => tap()}>
                <span className="truncate">{t("payments.here.signIn", { name: creditorName })}</span>
              </Link>
            </Button>
          ) : (
            <Button className="h-12 w-full rounded-xl text-base" onClick={() => { tap(); onOpenChange(false); onTransferred?.(); }}>
              <CheckCircle2Icon className="size-4" />
              <span className="truncate">{t("payments.here.sent", { name: creditorName })}</span>
            </Button>
          )}
          <p className="mt-2 text-pretty text-center text-[13px] text-muted-foreground">{t(guest ? "payments.here.afterGuest" : "payments.here.after", { name: creditorName })}</p>
        </div>
      }
    >
      <div>
        <div className="relative border-b border-border pb-3">
          <p className={cn("font-bold tracking-tight", amount > 0 ? "text-3xl tabular-nums" : "pr-24 text-xl")}>{amount > 0 ? formatCurrency(amount, currency) : t("payments.here.pickFirst")}</p>
          <HeaderPeek mood="happy" />
        </div>
        {people.length > 1 ? (
          <div className="mt-4" role="group" aria-label={t("payments.here.who")}>
            <p className="text-sm font-semibold">{t("payments.here.who")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {people.map((person) => (
                <Button key={person.id} variant={person.id === whoId ? "default" : "outline"} aria-pressed={person.id === whoId} className="h-11 max-w-full rounded-xl px-3" onClick={() => { tap(); setWhoId(person.id); }}>
                  <span className="truncate">{person.name}</span>
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        {methods.length > 1 ? (
          <Tabs value={method} onValueChange={(value) => { tap(); setPicked(value as PayMethod); }} className="mt-4">
            <TabsList className="h-11 w-full">
              {methods.map((each) => <TabsTrigger key={each} value={each} className="h-full">{each === "bank" ? bankName : "MoMo"}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        ) : null}
        {qr ? (
          <div className="mx-auto mt-4 w-44 rounded-2xl border bg-white p-2 sm:w-52">
            <img src={qr} alt={t("payments.here.qr")} className="aspect-square w-full object-contain" />
          </div>
        ) : null}
        {qr ? <p className="mt-2 text-center text-[13px] text-muted-foreground">{t(method === "bank" ? "payments.here.scanBank" : "payments.here.scanMomo")}</p> : null}
        <dl className="mt-3 divide-y divide-border rounded-2xl bg-muted/60 px-4">
          {rows.map((row) => (
            <div key={row.label} className="flex min-h-14 items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <dt className="text-[13px] text-muted-foreground">{row.label}{row.hint ? `, ${row.hint}` : ""}</dt>
                <dd className="break-words font-semibold tabular-nums">{row.shown ?? row.value}</dd>
              </div>
              <Button variant="ghost" size="icon" className="-mr-2 size-11 shrink-0 rounded-xl" aria-label={t("payments.here.copy", { what: row.label })} onClick={() => void copy(row.value)}>
                <CopyIcon className="size-4" />
              </Button>
            </div>
          ))}
        </dl>
        {onSepay ? (
          <Button variant="ghost" className="mt-2 h-11 w-full rounded-xl" onClick={() => { tap(); onSepay(); }}>
            {t("payments.payViaSePay")}
          </Button>
        ) : null}
      </div>
    </BottomSheet>
  );
}
