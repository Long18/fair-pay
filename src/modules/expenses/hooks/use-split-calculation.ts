import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { ParticipantSplit } from "../types";

export interface SplitCalculation {
  participants: ParticipantSplit[];
  addParticipant: (userId: string) => void;
  addParticipantByEmail: (email: string) => void;
  removeParticipant: (userIdOrEmail: string) => void;
  setSplitValue: (userIdOrEmail: string, value: number) => void;
  recalculate: (amount: number, method: 'equal' | 'exact' | 'percentage') => void;
  isValid: boolean;
  totalSplit: number;
}

/** Currencies without a minor unit: shares must be whole numbers. */
const ZERO_DECIMAL_CURRENCIES = new Set(["VND"]);

const roundTo = (value: number, unit: number): number =>
  unit === 1 ? Math.round(value) : Math.round(value * 100) / 100;

/** Percentages may be typed as 33.33 x 3, so 100 is matched loosely. */
const FULL_PERCENTAGE_TOLERANCE = 0.1;

export const useSplitCalculation = (
  initialSplits?: ParticipantSplit[],
  currency?: string
): SplitCalculation => {
  const unit = currency && ZERO_DECIMAL_CURRENCIES.has(currency) ? 1 : 0.01;
  const [participants, setParticipants] = useState<ParticipantSplit[]>(initialSplits || []);
  const [lastAmount, setLastAmount] = useState<number>(0);
  const [lastMethod, setLastMethod] = useState<'equal' | 'exact' | 'percentage'>('equal');
  const hydratedSplitsRef = useRef<string | null>(null);

  useEffect(() => {
    if (!initialSplits || initialSplits.length === 0) {
      return;
    }

    const signature = initialSplits
      .map((split) => `${split.user_id || split.pending_email || ""}:${split.computed_amount ?? ""}`)
      .join("|");

    if (hydratedSplitsRef.current === signature) {
      return;
    }

    hydratedSplitsRef.current = signature;
    setParticipants(initialSplits);
  }, [initialSplits]);

  const addParticipant = useCallback((userId: string) => {
    if (!userId) {
      console.warn('[useSplitCalculation] Attempted to add participant with invalid userId:', userId);
      return;
    }

    setParticipants(prev => {
      if (prev.find(p => p.user_id === userId)) {
        return prev;
      }
      return [...prev, { user_id: userId, split_value: 0, computed_amount: 0 }];
    });
  }, []);

  const addParticipantByEmail = useCallback((email: string) => {
    if (!email) {
      console.warn('[useSplitCalculation] Attempted to add participant with invalid email:', email);
      return;
    }

    const normalizedEmail = email.toLowerCase();
    setParticipants(prev => {
      if (prev.find(p => p.pending_email === normalizedEmail)) {
        return prev;
      }
      return [...prev, { pending_email: normalizedEmail, split_value: 0, computed_amount: 0 }];
    });
  }, []);

  const removeParticipant = useCallback((userIdOrEmail: string) => {
    setParticipants(prev => prev.filter(p =>
      p.user_id !== userIdOrEmail && p.pending_email !== userIdOrEmail
    ));
  }, []);

  const setSplitValue = useCallback((userIdOrEmail: string, value: number) => {
    setParticipants(prev =>
      prev.map(p => {
        const key = p.user_id || p.pending_email || '';
        if (key !== userIdOrEmail) return p;
        return {
          ...p,
          split_value: value,
          computed_amount: lastMethod === 'exact'
            ? value
            : (lastMethod === 'percentage'
                ? roundTo(lastAmount * value / 100, unit)
                : p.computed_amount)
        };
      })
    );
  }, [lastAmount, lastMethod, unit]);

  const recalculate = useCallback((amount: number, method: 'equal' | 'exact' | 'percentage') => {
    // Store for use in setSplitValue
    setLastAmount(amount);
    setLastMethod(method);
    
    setParticipants(prev => {
      if (prev.length === 0 || amount <= 0) return prev;

      switch (method) {
        case 'equal': {
          const perPerson = roundTo(amount / prev.length, unit);
          const remainder = Math.round((amount - perPerson * prev.length) * 100) / 100;

          return prev.map((p, index) => ({
            ...p,
            split_value: undefined,
            computed_amount: index === 0 ? perPerson + remainder : perPerson,
          }));
        }

        case 'exact': {
          return prev.map(p => ({
            ...p,
            computed_amount: p.split_value || 0,
          }));
        }

        case 'percentage': {
          const next = prev.map(p => ({
            ...p,
            computed_amount: roundTo(amount * (p.split_value || 0) / 100, unit),
          }));

          const totalPercentage = prev.reduce((sum, p) => sum + (p.split_value || 0), 0);
          if (Math.abs(totalPercentage - 100) > FULL_PERCENTAGE_TOLERANCE) return next;

          // Rounding leftovers go to the largest share so the shares add up to the amount.
          const leftover = amount - next.reduce((sum, p) => sum + p.computed_amount, 0);
          const largest = next.reduce(
            (best, p, index) => (p.computed_amount > next[best].computed_amount ? index : best),
            0
          );
          next[largest].computed_amount =
            Math.round((next[largest].computed_amount + leftover) * 100) / 100;
          return next;
        }

        default:
          return prev;
      }
    });
  }, [unit]);

  const totalSplit = useMemo(() => {
    return participants.reduce((sum, p) => sum + (p.computed_amount || 0), 0);
  }, [participants]);

  const isValid = useMemo(() => {
    if (participants.length === 0 || totalSplit <= 0) return false;
    // Older expenses can carry fractions of a dong, so one unit of drift is accepted.
    return Math.abs(totalSplit - lastAmount) <= unit;
  }, [participants.length, totalSplit, lastAmount, unit]);

  return {
    participants,
    addParticipant,
    addParticipantByEmail,
    removeParticipant,
    setSplitValue,
    recalculate,
    isValid,
    totalSplit,
  };
};
