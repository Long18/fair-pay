import { useState, useCallback, useRef } from 'react';
import { supabaseClient } from '@/utility/supabaseClient';
import { gooeyToast as toast } from 'goey-toast';
import { useTranslation } from 'react-i18next';
import { dispatchSettlementEvent, trackSettlementCompleted } from '@/lib/settlement-events';
import { useUndoManager } from '@/contexts/undo-manager';
import { trackEvent } from '@/lib/analytics/track';

/** Admin settles for others: closes the given shares and tells the people involved once. */
export function useSettleSplits() {
  const { t } = useTranslation();
  const [isSettling, setIsSettling] = useState(false);
  const onSettledRef = useRef<(() => void) | null>(null);
  const { registerUndo } = useUndoManager();

  const settle = useCallback(
    async (splitIds: string[], onSettled?: () => void) => {
      if (splitIds.length === 0) {
        toast.error(t('debts.noSplitsSelected', 'No expenses selected'));
        return { success: false };
      }

      onSettledRef.current = onSettled || null;
      setIsSettling(true);

      try {
        const { data, error } = await supabaseClient.rpc('settle_splits_batch', {
          p_split_ids: splitIds,
        });
        if (error) throw error;

        dispatchSettlementEvent();
        trackSettlementCompleted({
          split_count: splitIds.length,
          settlement_type: "batch_splits",
        });
        onSettledRef.current?.();

        // Undo also takes back the history lines and the notifications
        registerUndo({
          key: `settle:${splitIds.join(',')}`,
          actionType: 'update',
          message: t('debts.settledSuccess', '{{count}} expense(s) settled. Undo?', {
            count: splitIds.length,
          }),
          undoFn: async () => {
            const { error: undoError } = await supabaseClient.rpc('undo_admin_settle', {
              p_settlement_id: data.settlement_id,
            });
            if (undoError) throw new Error(undoError.message);
            trackEvent({
              eventName: 'settlement_undone',
              flowName: 'settlement',
              stepName: 'undone',
              properties: { split_count: splitIds.length, settlement_type: 'batch_splits' },
            });
            dispatchSettlementEvent();
            onSettledRef.current?.();
          },
        });

        return { success: true, data };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        trackEvent({
          eventName: 'payment_record_failed',
          flowName: 'settlement',
          stepName: 'failed',
          resultStatus: 'failed',
          properties: { settlement_type: 'batch_splits', reason: message.slice(0, 120) },
        });
        toast.error(t('debts.settleError', 'Failed to settle expenses: {{message}}', { message }));
        return { success: false };
      } finally {
        setIsSettling(false);
      }
    },
    [t, registerUndo],
  );

  return { settle, isSettling };
}
