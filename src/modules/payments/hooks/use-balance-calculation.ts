import { useMemo } from "react";
import { UserBalance } from "../types";
import type { ExpenseSplit, ExpenseWithSplits } from "@/modules/expenses/types";

interface UseBalanceCalculationProps {
  expenses: ExpenseWithSplits[];
  members: Array<{ id: string; full_name: string; avatar_url?: string | null }>;
}

type BalanceMember = { id: string; full_name: string; avatar_url?: string | null };

const toAmount = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** What is still unpaid on a split. Mirrors the server's debt aggregation. */
export const getSplitRemaining = (split: Pick<ExpenseSplit, "computed_amount" | "settled_amount">): number =>
  Math.max(0, toAmount(split.computed_amount) - toAmount(split.settled_amount));

/**
 * Net balance per person (no hooks, callable from loops).
 *
 * Every unpaid share moves money from the participant to the payer, so the
 * balances always sum to 0. What has been paid lives on the split itself
 * (`settled_amount`). Rows in `payments` are a log of the same money, so adding
 * them here would count it twice.
 * Positive = others owe this person. Negative = this person owes others.
 */
export const calculateBalances = (
  expenses: ExpenseWithSplits[],
  members: BalanceMember[]
): UserBalance[] => {
  const balanceById = new Map<string, number>(members.map((member) => [member.id, 0]));
  const pendingEmails = new Set<string>();

  const addTo = (id: string, delta: number) => {
    balanceById.set(id, (balanceById.get(id) ?? 0) + delta);
  };

  expenses.forEach((expense) => {
    if (expense.is_payment) return;

    const payerId = expense.paid_by_user_id;
    addTo(payerId, 0);

    (expense.splits || expense.expense_splits || []).forEach((split) => {
      const participantId = split.user_id ?? split.pending_email;
      if (!participantId || participantId === payerId) return;
      if (!split.user_id) pendingEmails.add(participantId);

      const remaining = getSplitRemaining(split);
      addTo(payerId, remaining);
      addTo(participantId, -remaining);
    });
  });

  const memberById = new Map(members.map((member) => [member.id, member]));

  return Array.from(balanceById.entries())
    .map(([userId, balance]): UserBalance => {
      const member = memberById.get(userId);
      return {
        user_id: userId,
        // Not in the group any more, or invited by email and not registered yet.
        user_name: member?.full_name || (pendingEmails.has(userId) ? userId : "Former Member"),
        avatar_url: member?.avatar_url || null,
        balance: Math.round(balance * 100) / 100,
      };
    })
    .sort((a, b) => a.balance - b.balance);
};

export interface DirectDebt {
  from: string;
  to: string;
  amount: number;
}

/** Who really owes whom: one net amount for each pair of people. */
export const calculateDirectDebts = (expenses: ExpenseWithSplits[]): DirectDebt[] => {
  const netByPair = new Map<string, DirectDebt>();

  expenses.forEach((expense) => {
    if (expense.is_payment) return;
    const payerId = expense.paid_by_user_id;

    (expense.splits || expense.expense_splits || []).forEach((split) => {
      const debtorId = split.user_id ?? split.pending_email;
      if (!debtorId || debtorId === payerId) return;
      const [first, second] = [debtorId, payerId].sort();
      const pair = netByPair.get(`${first}|${second}`) ?? { from: first, to: second, amount: 0 };
      pair.amount += debtorId === first ? getSplitRemaining(split) : -getSplitRemaining(split);
      netByPair.set(`${first}|${second}`, pair);
    });
  });

  return Array.from(netByPair.values())
    .map(({ from, to, amount }) =>
      amount >= 0 ? { from, to, amount } : { from: to, to: from, amount: -amount },
    )
    .map((debt) => ({ ...debt, amount: Math.round(debt.amount * 100) / 100 }))
    .filter((debt) => debt.amount > 0.01);
};

/** React Hook version of {@link calculateBalances}. */
export const useBalanceCalculation = ({
  expenses,
  members,
}: UseBalanceCalculationProps): UserBalance[] => {
  return useMemo(
    () => calculateBalances(expenses, members),
    [expenses, members]
  );
};

/**
 * Get individual debts from current user's perspective
 * Returns list of people current user owes or who owe them
 */
export const useMyDebts = (
  balances: UserBalance[],
  currentUserId: string
): Array<{ user: UserBalance; amount: number; type: 'owes_me' | 'i_owe' }> => {
  return useMemo(() => {
    const currentBalance = balances.find(b => b.user_id === currentUserId);
    if (!currentBalance) return [];

    // Simple approach: show direct relationships
    // Future: implement debt simplification algorithm
    return balances
      .map(user => {
        if (user.user_id === currentUserId || user.balance === 0) return null;

        const myBalance = currentBalance.balance;
        const theirBalance = user.balance;

        // Determine relationship
        if (theirBalance < 0 && myBalance > 0) {
          // They owe me
          return {
            user,
            amount: Math.abs(theirBalance),
            type: 'owes_me' as const,
          };
        } else if (myBalance < 0 && theirBalance > 0) {
          // I owe them
          return {
            user,
            amount: Math.abs(myBalance),
            type: 'i_owe' as const,
          };
        }
        return null;
      })
      .filter((debt): debt is NonNullable<typeof debt> => debt !== null);
  }, [balances, currentUserId]);
};
