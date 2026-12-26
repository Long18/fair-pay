import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CheckCircle2Icon, Loader2Icon } from '@/components/ui/icons';
import { formatNumber } from '@/lib/locale-utils';
import { PAYMENT_METHODS, PaymentMethod } from '@/lib/payment-methods';
import { useHaptics } from '@/hooks/use-haptics';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { SPRING_DEFAULT, SPRING_GENTLE, ENTRANCE_Y, STAGGER_DELAY } from '@/lib/animation';
import { useTrackEvent } from '@/hooks/use-track-event';
import { dateUtils } from '@/lib/date-utils';

interface QuickSettlementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipientName: string;
  recipientId?: string;
  amount: number;
  currency?: string;
  onConfirm: (data: {
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate: string;
    notes: string;
  }) => Promise<void>;
  isLoading?: boolean;
}

export function QuickSettlementDialog({
  open,
  onOpenChange,
  recipientName,
  amount,
  currency = '₫',
  onConfirm,
  isLoading = false,
}: QuickSettlementDialogProps) {
  const { t } = useTranslation();
  const { tap, success } = useHaptics();
  const { track } = useTrackEvent();
  const reduced = useReducedMotion();
  const [isPartialPayment, setIsPartialPayment] = useState(false);
  const [partialAmount, setPartialAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentDate, setPaymentDate] = useState(
    () => dateUtils.formatForInput(new Date())
  );
  const [notes, setNotes] = useState('');

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      track({
        eventName: 'payment_options_opened',
        flowName: 'debt-settle',
        stepName: 'payment-options',
      });
    }
    onOpenChange(nextOpen);
  };

  const effectiveAmount = isPartialPayment
    ? parseFloat(partialAmount) || 0
    : amount;

  const handleConfirm = async () => {
    track({
      eventName: 'debt_settle_submitted',
      flowName: 'debt-settle',
      stepName: 'submit',
      properties: { payment_method: paymentMethod },
    });
    try {
      await onConfirm({
        amount: effectiveAmount,
        paymentMethod,
        paymentDate,
        notes,
      });
      track({
        eventName: 'debt_settle_success',
        flowName: 'debt-settle',
        stepName: 'success',
        resultStatus: 'success',
        properties: { payment_method: paymentMethod },
      });
    } catch {
      track({
        eventName: 'debt_settle_failed',
        flowName: 'debt-settle',
        stepName: 'failed',
        resultStatus: 'failed',
      });
      return;
    }

    // Reset form
    setIsPartialPayment(false);
    setPartialAmount('');
    setPaymentMethod('cash');
    setPaymentDate(dateUtils.formatForInput(new Date()));
    setNotes('');
    success();
  };

  const handleQuickAmount = (amt: number) => {
    tap();
    setIsPartialPayment(true);
    setPartialAmount(amt.toString());
  };

  // Generate quick amount suggestions
  const quickAmounts = [50000, 100000, 200000, 500000, 1000000].filter(
    (amt) => amt < amount
  );

  const isValidAmount =
    effectiveAmount > 0 && effectiveAmount <= amount;

  const footerButtons = (
    <div className="flex gap-2 w-full">
      <Button
        variant="outline"
        onClick={() => onOpenChange(false)}
        disabled={isLoading}
        className="flex-1 min-h-[44px]"
      >
        {t('common.cancel', 'Cancel')}
      </Button>
      <Button
        onClick={handleConfirm}
        disabled={isLoading || !isValidAmount}
        className="flex-1 min-h-[44px]"
      >
        {isLoading ? (
          <>
            <Loader2Icon className="h-4 w-4 mr-2 animate-spin" />
            {t('payments.quickSettle.recording', 'Recording...')}
          </>
        ) : (
          <>
            <CheckCircle2Icon className="h-4 w-4 mr-2" />
            {t('payments.quickSettle.recordPayment', 'Record Payment')}
          </>
        )}
      </Button>
    </div>
  );

  return (
    <BottomSheet
      open={open}
      onOpenChange={handleOpenChange}
      title={t('payments.quickSettle.title', 'Settle with {{name}}', { name: recipientName })}
      description={t('payments.quickSettle.description', 'Record a payment to settle your debt.')}
      footer={footerButtons}
    >
      <div className="space-y-4">
        {/* Amount Display — payment counter entrance */}
        <motion.div
          className="p-4 rounded-lg bg-accent"
          initial={reduced ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={SPRING_DEFAULT}
        >
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">
              {t('payments.quickSettle.amountToPay', 'Amount to Pay')}
            </span>
            <div className="text-right">
              <p className="text-xl sm:text-2xl font-bold text-primary">
                {formatNumber(isPartialPayment ? effectiveAmount : amount)}{' '}
                {currency}
              </p>
              {!isPartialPayment && (
                <p className="text-xs text-muted-foreground">
                  {t('payments.quickSettle.fullBalance', 'Full balance')}
                </p>
              )}
              {isPartialPayment && effectiveAmount > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t('payments.quickSettle.remaining', '{{amount}} {{currency}} remaining', {
                    amount: formatNumber(amount - effectiveAmount),
                    currency,
                  })}
                </p>
              )}
            </div>
          </div>
        </motion.div>

        {/* Partial Payment Option */}
        <motion.div
          className="space-y-2"
          initial={reduced ? false : { opacity: 0, y: ENTRANCE_Y }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING_GENTLE, delay: STAGGER_DELAY }}
        >
          <div className="flex items-center gap-2 min-h-[44px]">
            <Checkbox
              id="partial"
              checked={isPartialPayment}
              onCheckedChange={(checked) => {
                tap();
                setIsPartialPayment(checked === true);
                if (!checked) setPartialAmount('');
              }}
              className="h-5 w-5"
            />
            <label htmlFor="partial" className="text-sm font-medium cursor-pointer flex-1">
              {t('payments.quickSettle.partialLabel', 'Pay partial amount')}
            </label>
          </div>
          {isPartialPayment && (
            <div className="ml-7 space-y-3">
              <Input
                type="number"
                placeholder={t('payments.quickSettle.amountPlaceholder', 'Enter amount')}
                value={partialAmount}
                onChange={(e) => setPartialAmount(e.target.value)}
                min="1"
                max={amount}
                className="text-base min-h-[44px]"
              />
              {/* Quick Amounts */}
              {quickAmounts.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {quickAmounts.map((amt) => (
                    <Badge
                      key={amt}
                      variant="outline"
                      className="cursor-pointer hover:bg-accent transition-colors min-h-[36px] px-3 py-2"
                      onClick={() => handleQuickAmount(amt)}
                    >
                      {formatNumber(amt)} {currency}
                    </Badge>
                  ))}
                  <Badge
                    variant="outline"
                    className="cursor-pointer hover:bg-accent transition-colors min-h-[36px] px-3 py-2"
                    onClick={() => handleQuickAmount(Math.round(amount / 2))}
                  >
                    {t('payments.quickSettle.half', 'Half ({{amount}} {{currency}})', {
                      amount: formatNumber(Math.round(amount / 2)),
                      currency,
                    })}
                  </Badge>
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Payment Method */}
        <motion.div
          className="space-y-2"
          initial={reduced ? false : { opacity: 0, y: ENTRANCE_Y }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING_GENTLE, delay: STAGGER_DELAY * 2 }}
        >
          <label htmlFor="quick-settle-payment-method" className="text-sm font-medium">
            {t('payments.quickSettle.paymentMethod', 'Payment Method')}
          </label>
          <Select
            value={paymentMethod}
            onValueChange={(v) => {
              tap();
              setPaymentMethod(v as PaymentMethod);
              track({
                eventName: 'payment_method_selected',
                flowName: 'debt-settle',
                stepName: 'method',
                properties: { payment_method: v },
              });
            }}
          >
            <SelectTrigger id="quick-settle-payment-method" className="min-h-[44px]">
              <SelectValue placeholder={t('payments.quickSettle.selectMethod', 'Select payment method')} />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PAYMENT_METHODS).map(([value, config]) => (
                <SelectItem key={value} value={value} className="min-h-[44px]">
                  {config.icon} {config.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </motion.div>

        {/* Payment Date */}
        <motion.div
          className="space-y-2"
          initial={reduced ? false : { opacity: 0, y: ENTRANCE_Y }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING_GENTLE, delay: STAGGER_DELAY * 3 }}
        >
          <label htmlFor="quick-settle-payment-date" className="text-sm font-medium">
            {t('payments.quickSettle.paymentDate', 'Payment Date')}
          </label>
          <Input
            id="quick-settle-payment-date"
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            max={dateUtils.formatForInput(new Date())}
            className="text-base min-h-[44px]"
          />
        </motion.div>

        {/* Notes */}
        <motion.div
          className="space-y-2"
          initial={reduced ? false : { opacity: 0, y: ENTRANCE_Y }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING_GENTLE, delay: STAGGER_DELAY * 4 }}
        >
          <label htmlFor="quick-settle-notes" className="text-sm font-medium">
            {t('payments.quickSettle.notes', 'Notes (optional)')}
          </label>
          <Textarea
            id="quick-settle-notes"
            placeholder={t('payments.quickSettle.notesPlaceholder', 'Add any notes about this payment...')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="text-base"
          />
        </motion.div>
      </div>
    </BottomSheet>
  );
}
