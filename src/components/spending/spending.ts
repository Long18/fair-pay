import {
  addDays, addMonths, addYears, differenceInCalendarDays, differenceInCalendarMonths, endOfMonth, endOfYear, format,
  isLastDayOfMonth, min, parseISO, startOfMonth, startOfYear, subMonths, subYears,
} from "date-fns";
import type { DateRange, DateRangePreset } from "@/hooks/analytics/use-spending-summary";

/** One thing the viewer had a share in. */
export interface SpendingItem {
  id: string;
  title: string;
  share: number;
  /** yyyy-MM-dd */
  date: string;
  category: string;
}

export interface CategorySpending {
  id: string;
  items: SpendingItem[];
  sum: number;
}

export interface SpendingColumn {
  label: string;
  sum: number;
  count: number;
  categories: CategorySpending[];
}

const day = (date: Date) => format(date, "yyyy-MM-dd");
export const sumOf = (items: SpendingItem[]) => items.reduce((total, item) => total + item.share, 0);

/** Biggest category first, newest item first inside each. */
export function byCategory(items: SpendingItem[]): CategorySpending[] {
  const groups = new Map<string, SpendingItem[]>();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups]
    .map(([id, list]) => ({ id, items: list.sort((a, b) => b.date.localeCompare(a.date)), sum: sumOf(list) }))
    .sort((a, b) => b.sum - a.sum);
}

export function rangeOf(preset: DateRangePreset, custom?: DateRange, today = new Date()): DateRange {
  switch (preset) {
    case "last_month":
      return { start: startOfMonth(subMonths(today, 1)), end: endOfMonth(subMonths(today, 1)) };
    case "this_year":
      return { start: startOfYear(today), end: endOfYear(today) };
    case "last_year":
      return { start: startOfYear(subYears(today, 1)), end: endOfYear(subYears(today, 1)) };
    case "all_time":
      return { start: new Date(2020, 0, 1), end: today };
    case "custom":
      if (custom) return custom;
  }
  return { start: startOfMonth(today), end: endOfMonth(today) };
}

/** What to compare with. A period still running is compared with the same days of the one before it. */
export function rangeBefore(preset: DateRangePreset, today = new Date()): DateRange | null {
  switch (preset) {
    case "this_month": {
      const before = subMonths(today, 1);
      return { start: startOfMonth(before), end: isLastDayOfMonth(today) ? endOfMonth(before) : before };
    }
    case "last_month":
      return rangeOf("this_month", undefined, subMonths(today, 2));
    case "this_year":
      return { start: startOfYear(subYears(today, 1)), end: subYears(today, 1) };
    case "last_year":
      return rangeOf("this_year", undefined, subYears(today, 2));
    default:
      return null;
  }
}

/** The category that explains most of a rise or a fall. */
export function mainChange(now: CategorySpending[], before: CategorySpending[], diff: number): string {
  const change = new Map(now.map((category) => [category.id, category.sum]));
  for (const { id, sum } of before) change.set(id, (change.get(id) ?? 0) - sum);
  return [...change].sort((a, b) => (b[1] - a[1]) * Math.sign(diff))[0][0];
}

export type ColumnUnit = "week" | "month" | "year";

/** Weeks for up to a month, then months for up to a year, then years. */
export function columnsOf({ start, end }: DateRange, items: SpendingItem[], vi: boolean): { unit: ColumnUnit; columns: SpendingColumn[] } {
  const column = (from: Date, to: Date, label: string): SpendingColumn => {
    const inside = items.filter((item) => item.date >= day(from) && item.date <= day(to));
    return { label, sum: sumOf(inside), count: inside.length, categories: byCategory(inside) };
  };
  const days = differenceInCalendarDays(end, start) + 1;
  if (days <= 31) {
    const count = Math.min(4, Math.ceil(days / 7));
    const sameMonth = start.getMonth() === end.getMonth();
    return {
      unit: "week",
      columns: Array.from({ length: count }, (_, i) => {
        const from = addDays(start, i * 7);
        // The last column takes the days left over
        const to = i === count - 1 ? end : addDays(from, 6);
        return column(from, to, sameMonth ? `${format(from, "d")}–${format(to, "d/M")}` : `${format(from, "d/M")}–${format(to, "d/M")}`);
      }),
    };
  }
  // Empty months or years on both sides say nothing, so only the used stretch is drawn
  const dates = items.map((item) => item.date).sort();
  if (!dates.length) return { unit: "month", columns: [] };
  const first = parseISO(dates[0]);
  const last = min([end, parseISO(dates[dates.length - 1])]);
  const months = differenceInCalendarMonths(end, start) + 1;
  if (months <= 12) {
    const sameYear = first.getFullYear() === last.getFullYear();
    return {
      unit: "month",
      columns: Array.from({ length: differenceInCalendarMonths(last, first) + 1 }, (_, i) => {
        const month = addMonths(startOfMonth(first), i);
        const name = vi ? `T${format(month, "M")}` : format(month, "MMM");
        return column(month, endOfMonth(month), sameYear ? name : `${name}/${format(month, "yy")}`);
      }),
    };
  }
  return {
    unit: "year",
    columns: Array.from({ length: last.getFullYear() - first.getFullYear() + 1 }, (_, i) => {
      const year = addYears(startOfYear(first), i);
      return column(year, endOfYear(year), format(year, "yyyy"));
    }),
  };
}

/** 610000 is "610k", 12500000 is "12,5tr". */
export function shortMoney(amount: number, vi: boolean): string {
  if (amount < 10_000_000) return `${Math.round(amount / 1000).toLocaleString(vi ? "vi-VN" : "en-US")}k`;
  const millions = (amount / 1_000_000).toLocaleString(vi ? "vi-VN" : "en-US", { maximumFractionDigits: 1 });
  return `${millions}${vi ? "tr" : "M"}`;
}
