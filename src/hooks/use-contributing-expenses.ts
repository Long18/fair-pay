import { onSettlementEvent } from '@/lib/settlement-events';
import { useState, useEffect, useRef } from 'react';
import { supabaseClient } from '@/utility/supabaseClient';
import { useGetIdentity } from '@refinedev/core';
import { Profile } from '@/modules/profile/types';
import { dateUtils } from '@/lib/date-utils';
import { getSplitRemaining } from '@/modules/payments/hooks/use-balance-calculation';

export interface ContributingExpense {
  id: string; // split ID (used for settlement)
  split_id: string;
  expense_id: string;
  description: string;
  amount: number;
  currency: string;
  expense_date: string;
  group_id?: string | null;
  group_name?: string | null;
  category?: string | null;
  my_share: number;
  settled_amount: number;
  settled_at?: string | null;
  direction: 'i_owe' | 'they_owe'; // whether I owe them or they owe me
  status: 'paid' | 'unpaid' | 'partial';
  is_settled: boolean;
}

const SETTLED_TOLERANCE = 0.01;

/** Same rows the server counts: closed expenses and future dates are not debts yet. */
const isOpenLedgerExpense = (split: { expenses: unknown }): boolean => {
  const expense = split.expenses as { is_payment?: boolean; expense_date: string };
  return !expense.is_payment && expense.expense_date <= dateUtils.formatForInput(new Date());
};

type FetchStatus = 'idle' | 'loading' | 'success' | 'error';

export function useContributingExpenses(counterpartyId: string) {
  const { data: identity } = useGetIdentity<Profile>();
  const [expenses, setExpenses] = useState<ContributingExpense[]>([]);
  const [status, setStatus] = useState<FetchStatus>('idle');
  const [loadedForCounterpartyId, setLoadedForCounterpartyId] = useState<string | null>(
    null
  );
  const [error, setError] = useState<Error | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const lastLoadedCounterpartyIdRef = useRef<string | null>(null);

  const shouldFetch = Boolean(identity?.id && counterpartyId);
  const isLoading =
    shouldFetch &&
    loadedForCounterpartyId !== counterpartyId &&
    status !== 'error';

  useEffect(() => {
    if (!identity?.id || !counterpartyId) return;

    let cancelled = false;
    const targetCounterpartyId = counterpartyId;

    async function fetchExpenses() {
      if (lastLoadedCounterpartyIdRef.current !== targetCounterpartyId) {
        setExpenses([]);
      }
      setStatus('loading');
      setError(null);

      try {
        // Query expenses where counterparty paid and current user has a split (I owe them)
        // OR current user paid and counterparty has a split (they owe me)
        const { data: expensesPaidByCounterparty, error: paidByCounterpartyError } = await supabaseClient
          .from('expense_splits')
          .select(`
            id,
            computed_amount,
            is_settled,
            settled_amount,
            settled_at,
            expenses!inner (
              id,
              description,
              amount,
              currency,
              category,
              expense_date,
              is_payment,
              group_id,
              paid_by_user_id,
              groups (name)
            )
          `)
          .eq('user_id', identity!.id)
          .eq('expenses.paid_by_user_id', counterpartyId);

        if (paidByCounterpartyError) throw paidByCounterpartyError;

        // Query expenses where current user paid and counterparty has a split
        const { data: expensesPaidByMe, error: paidByMeError } = await supabaseClient
          .from('expense_splits')
          .select(`
            id,
            computed_amount,
            is_settled,
            settled_amount,
            settled_at,
            expenses!inner (
              id,
              description,
              amount,
              currency,
              category,
              expense_date,
              is_payment,
              group_id,
              paid_by_user_id,
              groups (name)
            )
          `)
          .eq('user_id', counterpartyId)
          .eq('expenses.paid_by_user_id', identity!.id);

        if (paidByMeError) throw paidByMeError;

        // Transform data - expenses where counterparty paid (I owe them)
        const iOweExpenses: ContributingExpense[] = (expensesPaidByCounterparty || [])
          .filter(isOpenLedgerExpense)
          .map(split => {
            const expense = split.expenses as any;
            const myShare = Number(split.computed_amount);
            const settledAmount = Number(split.settled_amount || 0);
            const remaining = getSplitRemaining(split);
            const isFullySettled = remaining <= SETTLED_TOLERANCE;
            const isPartiallySettled = settledAmount > 0 && !isFullySettled;

            return {
              id: split.id, // split ID for settlement
              split_id: split.id,
              expense_id: expense.id,
              description: expense.description,
              amount: Number(expense.amount),
              currency: expense.currency,
              expense_date: expense.expense_date,
              group_id: expense.group_id,
              group_name: expense.groups?.name || null,
              category: expense.category || null,
              // Open items show what is left to pay, closed ones the full share
              my_share: isFullySettled ? myShare : remaining,
              settled_amount: settledAmount,
              settled_at: split.settled_at || null,
              direction: 'i_owe' as const,
              status: isFullySettled ? 'paid' : isPartiallySettled ? 'partial' : 'unpaid',
              is_settled: isFullySettled,
            };
          });

        // Transform data - expenses where I paid (they owe me)
        const theyOweExpenses: ContributingExpense[] = (expensesPaidByMe || [])
          .filter(isOpenLedgerExpense)
          .map(split => {
            const expense = split.expenses as any;
            const theirShare = Number(split.computed_amount);
            const settledAmount = Number(split.settled_amount || 0);
            const remaining = getSplitRemaining(split);
            const isFullySettled = remaining <= SETTLED_TOLERANCE;
            const isPartiallySettled = settledAmount > 0 && !isFullySettled;

            return {
              id: split.id, // split ID for settlement
              split_id: split.id,
              expense_id: expense.id,
              description: expense.description,
              amount: Number(expense.amount),
              currency: expense.currency,
              expense_date: expense.expense_date,
              group_id: expense.group_id,
              group_name: expense.groups?.name || null,
              category: expense.category || null,
              // Open items show what is left to pay, closed ones the full share
              my_share: isFullySettled ? theirShare : remaining,
              settled_amount: settledAmount,
              settled_at: split.settled_at || null,
              direction: 'they_owe' as const,
              status: isFullySettled ? 'paid' : isPartiallySettled ? 'partial' : 'unpaid',
              is_settled: isFullySettled,
            };
          });

        // Combine both lists - no deduplication needed because:
        // Query 1 returns expenses paid by counterparty, Query 2 returns expenses paid by me.
        // Since each expense has a single paid_by_user_id, these sets are mutually exclusive.
        const contributingExpenses = [...iOweExpenses, ...theyOweExpenses];

        // Sort by date (newest first)
        contributingExpenses.sort((a, b) =>
          new Date(b.expense_date).getTime() - new Date(a.expense_date).getTime()
        );

        if (!cancelled) {
          setExpenses(contributingExpenses);
          lastLoadedCounterpartyIdRef.current = targetCounterpartyId;
          setLoadedForCounterpartyId(targetCounterpartyId);
          setStatus('success');
        }
      } catch (err) {
        console.error('Error fetching contributing expenses:', err);
        if (!cancelled) {
          setError(err as Error);
          setStatus('error');
        }
      }
    }

    fetchExpenses();
    return () => {
      cancelled = true;
    };
  }, [identity?.id, counterpartyId, refreshKey]);

  // A payment confirmed on another screen or phone
  useEffect(() => onSettlementEvent(() => setRefreshKey((k) => k + 1)), []);

  return {
    expenses,
    isLoading,
    error,
    refetch: () => setRefreshKey(k => k + 1)
  };
}
