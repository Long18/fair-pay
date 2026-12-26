import { useState } from "react";
import { useTranslation } from "react-i18next";
import { gooeyToast as toast } from "goey-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSettleSplits } from "@/hooks/balance/use-settle-splits";
import { fetchOpenSplitsBetween } from "@/lib/open-splits";

interface AdminSettleAllDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewerId: string;
  /** People whose open items with the viewer get closed. */
  personIds: string[];
  description: string;
  onSettled: () => void;
}

/** Admins only. The database checks the role again. */
export function AdminSettleAllDialog({
  open,
  onOpenChange,
  viewerId,
  personIds,
  description,
  onSettled,
}: AdminSettleAllDialogProps) {
  const { t } = useTranslation();
  const { settle } = useSettleSplits();
  const [isWorking, setIsWorking] = useState(false);

  const handleConfirm = async () => {
    setIsWorking(true);
    try {
      const ids = await fetchOpenSplitsBetween(viewerId, personIds);
      const result = await settle(ids, onSettled);
      if (result.success) onOpenChange(false);
    } catch {
      toast.error(t("balances.settleAllError", "Failed to settle all debts"));
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("balances.settleAllTitle", "Settle All Debts?")}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isWorking}>{t("common.cancel", "Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isWorking}
            onClick={(event) => {
              // Stay open until the server answers, so a failure can be retried here
              event.preventDefault();
              void handleConfirm();
            }}
          >
            {isWorking ? t("balances.settling", "Settling...") : t("balances.confirmSettle", "Settle All")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
