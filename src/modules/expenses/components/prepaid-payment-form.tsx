import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2Icon, CalendarIcon, BanknoteIcon, UserIcon } from '@/components/ui/icons';
import { formatNumber } from '@/lib/locale-utils';
import { RecurringExpense } from '../types/recurring';
import {
  calculatePrepaidUntil,
  calculateTotalPrepaidAmount,
  formatCoveragePeriod,
} from '../utils/prepaid-calculations';
import { dateUtils } from '@/lib/date-utils';
import { currencyUnit } from "@/lib/format-utils";

interface Member {
  id: string;
  full_name: string;
}

interface PrepaidPaymentFormProps {
  recurring: RecurringExpense;
  members: Member[];
  currentUserId: string;
  onSubmit: (periodsCount: number, amount: number, paidByUserId: string) => Promise<void>;
  isSubmitting?: boolean;
}

/**
 * PrepaidPaymentForm - Form for recording prepaid payments
 * 
 * Requirements: 1.1, 1.2, 1.5
 * - Input for number of periods to prepay
 * - Display calculated total amount
 * - Display calculated coverage period
 * - Validate period count >= 1
 * - Submit button to record prepaid payment
 */
export function PrepaidPaymentForm({
  recurring,
  members,
  currentUserId,
  onSubmit,
  isSubmitting = false,
}: PrepaidPaymentFormProps) {
  const { t, i18n } = useTranslation();
  const [periodsCount, setPeriodsCount] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);

  const template = recurring.template_expense || recurring.expenses;
  const periodAmount = template?.amount || 0;
  const currency = template?.currency || 'VND';
  const language = i18n.language === 'vi' ? 'vi' : 'en';
  
  // Default payer to template expense payer or current user
  const defaultPayer = template?.paid_by_user_id || currentUserId;
  const [paidByUserId, setPaidByUserId] = useState<string>(defaultPayer);

  // Calculate coverage period and total amount
  const { totalAmount, coveragePeriodText } = useMemo(() => {
    const total = calculateTotalPrepaidAmount(periodAmount, periodsCount);
    
    // Determine start date for coverage calculation
    let startDate: Date;
    if (recurring.prepaid_until && new Date(recurring.prepaid_until) > new Date()) {
      startDate = new Date(recurring.prepaid_until);
    } else {
      startDate = new Date(recurring.next_occurrence);
    }

    const endDate = recurring.end_date ? new Date(recurring.end_date) : null;
    const calculatedEnd = calculatePrepaidUntil(
      startDate,
      periodsCount,
      recurring.frequency,
      recurring.interval,
      endDate
    );

    const fromStr = dateUtils.formatForInput(startDate);
    const toStr = dateUtils.formatForInput(calculatedEnd);
    const periodText = formatCoveragePeriod(fromStr, toStr, language);

    return {
      totalAmount: total,
      coveragePeriodText: periodText,
    };
  }, [periodsCount, periodAmount, recurring, language]);

  const handlePeriodsChange = (value: string) => {
    const num = parseInt(value, 10);
    if (isNaN(num) || num < 1) {
      setPeriodsCount(1);
      if (value !== '' && (isNaN(num) || num < 1)) {
        setError(t('recurring.prepaid.invalidPeriodCount', 'Period count must be at least 1'));
      }
    } else {
      setPeriodsCount(num);
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (periodsCount < 1) {
      setError(t('recurring.prepaid.invalidPeriodCount', 'Period count must be at least 1'));
      return;
    }

    if (!paidByUserId) {
      setError(t('recurring.prepaid.selectPayer', 'Please select who pays'));
      return;
    }

    setError(null);
    await onSubmit(periodsCount, totalAmount, paidByUserId);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Period Amount Info */}
      <div className="p-3 rounded-lg bg-muted/50 space-y-1">
        <p className="text-sm text-muted-foreground">
          {t('recurring.prepaid.periodAmount', 'Amount per period')}
        </p>
        <p className="text-lg font-semibold">
          {formatNumber(periodAmount)} {currencyUnit(currency)}
        </p>
      </div>

      {/* Paid By Selection */}
      <div className="space-y-2">
        <Label htmlFor="paidBy" className="flex items-center gap-2">
          <UserIcon className="h-4 w-4" />
          {t('recurring.prepaid.paidBy', 'Paid by')}
        </Label>
        <select
          id="paidBy"
          value={paidByUserId}
          onChange={(e) => setPaidByUserId(e.target.value)}
          className="w-full h-11 px-3 border border-input rounded-lg bg-background"
        >
          <option value="">{t('common.select', 'Select...')}</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.full_name}{member.id === currentUserId ? ` (${t('common.you', 'You')})` : ''}
            </option>
          ))}
        </select>
      </div>

      {/* Number of Periods Input */}
      <div className="space-y-2">
        <Label htmlFor="periodsCount">
          {t('recurring.prepaid.periodsCount', 'Number of periods')}
        </Label>
        <Input
          id="periodsCount"
          type="number"
          min={1}
          max={24}
          value={periodsCount}
          onChange={(e) => handlePeriodsChange(e.target.value)}
          className="text-lg"
          aria-invalid={!!error}
        />
        {error && (
          <p className="text-sm text-destructive">{error}</p>
        )}
      </div>

      {/* Calculated Total Amount */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2">
          <BanknoteIcon className="h-4 w-4" />
          {t('recurring.prepaid.totalAmount', 'Total amount')}
        </Label>
        <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
          <p className="text-2xl font-bold text-primary">
            {formatNumber(totalAmount)} {currencyUnit(currency)}
          </p>
        </div>
      </div>

      {/* Coverage Period */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2">
          <CalendarIcon className="h-4 w-4" />
          {t('recurring.prepaid.coveragePeriod', 'Coverage period')}
        </Label>
        <div className="p-3 rounded-lg bg-muted/50">
          <p className="font-medium">{coveragePeriodText}</p>
        </div>
      </div>

      {/* Submit Button */}
      <Button
        type="submit"
        className="w-full"
        disabled={isSubmitting || periodsCount < 1 || !paidByUserId}
      >
        {isSubmitting ? (
          <>
            <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
            {t('common.loading', 'Loading...')}
          </>
        ) : (
          t('recurring.prepaid.recordPayment', 'Record prepaid payment')
        )}
      </Button>
    </form>
  );
}
