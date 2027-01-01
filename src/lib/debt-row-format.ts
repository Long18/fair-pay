import { format } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { formatCurrency } from "@/lib/locale-utils";

/** Day of an expense in a tight row: "19/12" (vi) or "Dec 19" (en). The year appears only when it is not this year. */
export function formatExpenseDay(value: string, language: string | undefined, now: Date = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const isVietnamese = (language ?? "vi").startsWith("vi");
  const sameYear = date.getFullYear() === now.getFullYear();
  if (isVietnamese) return format(date, sameYear ? "dd/MM" : "dd/MM/yyyy", { locale: vi });
  return format(date, sameYear ? "MMM d" : "MMM d, yyyy", { locale: enUS });
}

/** Secondary amounts share a line with the date, so VND drops the space before "₫". */
export function formatCompactAmount(amount: number, currency: string): string {
  return currency === "VND" ? formatCurrency(amount, currency).replace(/\s/g, "") : formatCurrency(amount, currency);
}
