import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PencilIcon } from "lucide-react";
import { formatCurrency, formatNumber } from "@/lib/locale-utils";
import { cn } from "@/lib/utils";
import { parseAmount } from "../claim-rules";

/** The figure follows the seam. Tapping it lets people type an exact sum instead. */
export function SlipAmount({ value, max, currency, tone, onChange, label }: { value: number; max: number; currency: string; tone: "owed" | "paid"; onChange?: (value: number) => void; label: string }) {
  const { t } = useTranslation();
  const [typing, setTyping] = useState(false);
  const look = cn("h-14 whitespace-nowrap text-[clamp(30px,9.4vw,40px)] font-extrabold leading-none tabular-nums tracking-tight transition-colors", tone === "owed" ? "text-semantic-negative" : "text-semantic-positive");
  if (typing) return (
    <div className="flex items-center justify-center">
      <input autoFocus onFocus={(e) => e.target.select()} aria-label={label} inputMode="numeric" autoComplete="off" className={cn(look, "w-full max-w-72 border-b-2 border-primary bg-transparent text-center outline-none")} value={value ? formatNumber(value) : ""} placeholder="0"
        onChange={(e) => onChange?.(Math.min(max, parseAmount(e.target.value)))} onBlur={() => setTyping(false)} onKeyDown={(e) => { if (e.key === "Enter") setTyping(false); }} />
    </div>
  );
  const text = formatCurrency(value, currency);
  if (!onChange) return <p className={cn(look, "flex items-center justify-center")}>{text}</p>;
  return (
    <button type="button" onClick={() => setTyping(true)} aria-label={`${label}: ${text}. ${t("claims.typeAmount")}`} className={cn(look, "group mx-auto flex cursor-text items-center justify-center gap-2 rounded-lg px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
      <span aria-hidden className="w-4" />{text}<PencilIcon aria-hidden className="size-4 text-muted-foreground" />
    </button>
  );
}
