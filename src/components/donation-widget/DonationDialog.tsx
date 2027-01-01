import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DonationSettings } from '@/types/donation';
import { RAIL, RailPanel, RailPanelClose } from '@/components/ui/floating-rail';
import { DonateBadge } from './donate-badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { generateVietQRDeeplink, findBankById, VIETQR_BANKS } from '@/lib/vietqr-banks';
import { gooeyToast as toast } from 'goey-toast';
import { CopyIcon } from "@/components/ui/icons";
import { useHaptics } from "@/hooks/use-haptics";
import { formatCurrency } from '@/lib/locale-utils';

interface DonationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: DonationSettings;
  /** The picture is still on its way down to the panel. */
  arriving?: boolean;
}

interface DetailRow {
  key: string;
  label: string;
  value: string;
  copyable?: boolean;
}

function parseDonationAmount(amount?: string): number | null {
  if (!amount?.trim()) return null;
  const digits = amount.replace(/\D/g, '');
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function DonationDialog({ open, onOpenChange, settings, arriving }: DonationDialogProps) {
  const { i18n, t } = useTranslation();
  const { tap } = useHaptics();
  const currentLang = i18n.language?.startsWith('vi') ? 'vi' : 'en';
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [thanks, setThanks] = useState(0);

  const donateMessage = settings.donate_message[currentLang] || settings.donate_message.en;
  const bankInfo = settings.bank_info;
  const hasBankInfo = Boolean(bankInfo?.account && bankInfo?.bank);
  const suggestedAmount = parseDonationAmount(bankInfo?.amount);

  const activeBankId = selectedBankId || bankInfo?.app || '';
  const bankDetails = activeBankId ? findBankById(activeBankId) : null;

  const detailRows = useMemo<DetailRow[]>(() => {
    if (!bankInfo) return [];

    const rows: DetailRow[] = [];
    if (bankInfo.accountName) {
      rows.push({
        key: 'account-name',
        label: t('settings.donation.accountName', 'Account Holder Name'),
        value: bankInfo.accountName,
      });
    }
    if (bankInfo.account) {
      rows.push({
        key: 'account-number',
        label: t('settings.donation.bankAccount', 'Account Number'),
        value: bankInfo.account,
        copyable: true,
      });
    }
    if (bankInfo.bank) {
      rows.push({
        key: 'bank-name',
        label: t('settings.donation.bankCode', 'Bank Code'),
        value: bankInfo.bank,
        copyable: true,
      });
    }

    return rows;
  }, [bankInfo, t]);

  const accountNumberRow = detailRows.find((row) => row.key === 'account-number');
  const otherRows = detailRows.filter((row) => row.key !== 'account-number');

  const handleOpenBankApp = (bankId?: string) => {
    const targetBankId = bankId || activeBankId;

    tap();

    if (hasBankInfo && targetBankId && bankInfo?.account && bankInfo?.bank) {
      const deeplink = generateVietQRDeeplink(
        targetBankId,
        bankInfo.account,
        bankInfo.bank,
        bankInfo.amount,
        bankInfo.description
      );

      window.location.href = deeplink;
      const bank = findBankById(targetBankId);
      toast.success(
        t('settings.donation.openingBankApp', 'Opening bank app...') +
        (bank ? ` (${bank.name})` : '')
      );
    } else {
      toast.info(t('settings.donation.scanQRCode', 'Please scan the QR code with your banking app'));
    }
  };

  const handleQRClick = () => {
    tap();
    if (activeBankId) {
      handleOpenBankApp();
      return;
    }
    toast.info(t('settings.donation.selectBankFirst', 'Please select your bank app first'));
  };

  const copyDetail = async (label: string, value: string) => {
    tap();
    try {
      await navigator.clipboard.writeText(value);
      setThanks((n) => n + 1);
      toast.success(
        t('settings.donation.copySuccess', '{{label}} copied', { label })
      );
    } catch {
      toast.error(
        t('settings.donation.copyFailed', 'Unable to copy {{label}}', { label })
      );
    }
  };

  const copyButton = (row: DetailRow, iconOnly = false) => (
    <Button
      type="button"
      variant="ghost"
      size={iconOnly ? 'icon' : 'sm'}
      className={iconOnly ? 'size-11 shrink-0' : 'h-11 shrink-0 gap-1.5 rounded-xl bg-card px-3.5 font-semibold'}
      onClick={() => copyDetail(row.label, row.value)}
      aria-label={t('settings.donation.copyField', 'Copy {{label}}', { label: row.label })}
    >
      <CopyIcon className="size-4" />
      {iconOnly ? null : t('settings.donation.copyButton', 'Copy')}
    </Button>
  );

  const title = settings.cta_text[currentLang] || settings.cta_text.en;

  return (
    <RailPanel
      id={RAIL.support.id}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={donateMessage}
      className="md:bottom-6 md:max-h-[calc(100dvh-7rem)] md:w-[22.5rem]"
      mascot={<DonateBadge photo={settings.avatar_image_url} arriving={arriving} thanks={thanks} />}
    >
      <RailPanelClose className="absolute right-2 top-2" />

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-[inherit] px-5 pb-5 pt-14">
        <header className="text-center">
          <p aria-hidden className="text-xl font-bold leading-tight [text-wrap:balance]">{title}</p>
          {donateMessage ? <p aria-hidden className="mt-1 text-sm leading-snug text-muted-foreground [text-wrap:pretty]">{donateMessage}</p> : null}
          {suggestedAmount !== null && (
            <p className="mt-2 text-sm text-muted-foreground">
              {t('settings.donation.amountLabel', 'Suggested amount')}{' '}
              <strong className="text-base font-bold tabular-nums text-foreground">{formatCurrency(suggestedAmount)}</strong>
            </p>
          )}
        </header>

        {settings.qr_code_image_url && (
          <div className="mt-4 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleQRClick}
              className="size-44 cursor-pointer overflow-hidden rounded-2xl bg-white p-2 ring-1 ring-border transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={hasBankInfo ? t('settings.donation.tapToOpenBank', 'Tap to open bank app') : t('settings.donation.qrCode', 'QR Code Image')}
            >
              <img src={settings.qr_code_image_url} alt="" className="size-full rounded-lg object-contain" />
            </button>
            <p className="text-center text-[13px] leading-snug text-muted-foreground">
              {hasBankInfo
                ? t('settings.donation.tapHint', 'Tap QR code to open banking app directly')
                : t('settings.donation.scanQRCodeHint', 'Scan the QR code with your banking app')}
            </p>
          </div>
        )}

        {accountNumberRow && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-muted/60 py-1.5 pl-4 pr-1.5">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-tight text-muted-foreground">{accountNumberRow.label}</p>
              <p className="break-all font-semibold leading-tight tabular-nums">{accountNumberRow.value}</p>
            </div>
            {copyButton(accountNumberRow)}
          </div>
        )}

        {hasBankInfo && (
          <div className="mt-3 grid gap-2">
            <Select value={selectedBankId} onValueChange={setSelectedBankId}>
              <SelectTrigger aria-label={t('settings.donation.selectYourBank', 'Select Your Bank App')} className="min-h-11 w-full rounded-xl">
                <SelectValue placeholder={
                  (bankInfo?.app && findBankById(bankInfo.app)?.name) ||
                  t('settings.donation.chooseBank', 'Choose your bank app')
                } />
              </SelectTrigger>
              <SelectContent className="max-h-[320px]">
                {VIETQR_BANKS.map((bank) => (
                  <SelectItem key={bank.id} value={bank.id} className="min-h-10">
                    <span className="font-medium">{bank.name}</span>{' '}
                    <span className="text-xs text-muted-foreground">({bank.code})</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              onClick={() => handleOpenBankApp()}
              disabled={!bankDetails}
              className="h-auto min-h-12 w-full rounded-2xl px-4 py-2.5 text-[15px] font-semibold leading-snug whitespace-normal"
            >
              {bankDetails
                ? t('settings.donation.openBankApp', 'Open {{bankName}} App', { bankName: bankDetails.shortName })
                : t('settings.donation.chooseBank', 'Choose your bank app')}
            </Button>
          </div>
        )}

        {otherRows.length > 0 && (
          <dl className="mt-4 divide-y divide-dashed divide-border border-t border-dashed border-border text-sm">
            {otherRows.map((row) => (
              <div key={row.key} className="flex min-h-11 items-center gap-3">
                <dt className="shrink-0 text-muted-foreground">{row.label}</dt>
                <dd className="min-w-0 flex-1 break-words text-right font-semibold">{row.value}</dd>
                {row.copyable ? copyButton(row, true) : null}
              </div>
            ))}
          </dl>
        )}
      </div>
    </RailPanel>
  );
}
