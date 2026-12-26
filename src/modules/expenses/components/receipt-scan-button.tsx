import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { gooeyToast as toast } from "goey-toast";
import { Button } from "@/components/ui/button";
import { FileImageIcon, Loader2Icon } from "@/components/ui/icons";
import { useHaptics } from "@/hooks/use-haptics";
import { journeyTracking } from "@/lib/journey-tracking";
import { parseReceipt, type ParsedReceipt } from "../utils/parse-receipt";

const MAX_SIZE_BYTES = 5 * 1024 * 1024;

interface ReceiptScanButtonProps {
  onScanned: (receipt: ParsedReceipt, file: File) => void;
  className?: string;
}

/** Reads a receipt photo on the device and hands back what it could find. */
export function ReceiptScanButton({ onScanned, className }: ReceiptScanButtonProps) {
  const { t } = useTranslation();
  const { tap } = useHaptics();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isScanning, setIsScanning] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > MAX_SIZE_BYTES) {
      toast.error(t("expenses.receiptScan.badFile", "Choose a photo under 5 MB."));
      return;
    }

    setIsScanning(true);
    journeyTracking.trackEvent({
      event_name: "receipt_scan_started",
      event_category: "expense",
      page_path: window.location.pathname,
      flow_name: "expense-create",
      step_name: "receipt-scan",
    });
    try {
      const { recognizeReceiptText } = await import("@/modules/ai-chat/utils/receipt-ocr-client");
      const receipt = parseReceipt(await recognizeReceiptText(file));
      onScanned(receipt, file);
      if (receipt.amount) {
        toast.success(t("expenses.receiptScan.done", "Filled in from the receipt. Check it before saving."));
      } else {
        toast.info(t("expenses.receiptScan.noTotal", "Could not read the total. The photo is attached, enter the amount yourself."));
      }
    } catch {
      toast.error(t("expenses.receiptScan.failed", "The scan did not finish. Try again, or enter the amount yourself."), {
        action: { label: t("expenses.receiptScan.retry", "Try again"), onClick: () => void handleFile(file) },
      });
    } finally {
      setIsScanning(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={className}
        disabled={isScanning}
        onClick={() => {
          tap();
          inputRef.current?.click();
        }}
      >
        {isScanning ? <Loader2Icon className="h-4 w-4 animate-spin" /> : <FileImageIcon className="h-4 w-4" />}
        {isScanning
          ? t("expenses.receiptScan.reading", "Reading the receipt…")
          : t("expenses.receiptScan.action", "Scan receipt")}
      </Button>
    </>
  );
}
