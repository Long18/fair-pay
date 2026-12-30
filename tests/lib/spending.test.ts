import { describe, expect, it } from "vitest";
import { byCategory, columnsOf, mainChange, rangeBefore, rangeOf, shortMoney, sumOf, type SpendingItem } from "@/components/spending/spending";
import { dateUtils } from "@/lib/date-utils";

const day = (range: { start: Date; end: Date } | null) => range && [range.start, range.end].map(dateUtils.formatForInput);
const item = (date: string, share: number, category = "Food & Drink"): SpendingItem => ({ id: date + category, title: "x", share, date, category });

describe("spending periods", () => {
  it("compares a running month with the same days of the month before", () => {
    expect(day(rangeBefore("this_month", new Date(2026, 11, 12)))).toEqual(["2026-11-01", "2026-11-12"]);
    // The last day stands for the whole month, whatever its length
    expect(day(rangeBefore("this_month", new Date(2026, 1, 28)))).toEqual(["2026-01-01", "2026-01-31"]);
    expect(day(rangeBefore("this_month", new Date(2026, 2, 30)))).toEqual(["2026-02-01", "2026-02-28"]);
  });

  it("compares a finished period with the whole one before it", () => {
    expect(day(rangeOf("last_month", undefined, new Date(2026, 2, 31)))).toEqual(["2026-02-01", "2026-02-28"]);
    expect(day(rangeBefore("last_month", new Date(2026, 2, 31)))).toEqual(["2026-01-01", "2026-01-31"]);
    expect(day(rangeBefore("last_year", new Date(2026, 5, 1)))).toEqual(["2024-01-01", "2024-12-31"]);
    expect(rangeBefore("all_time")).toBeNull();
    expect(rangeBefore("custom")).toBeNull();
  });
});

describe("spending columns", () => {
  it.each([[28, 1], [30, 3], [31, 0]])("keeps every day of a %i day month", (length, month) => {
    const range = { start: new Date(2026, month, 1), end: new Date(2026, month, length) };
    const items = Array.from({ length }, (_, i) => item(dateUtils.formatForInput(new Date(2026, month, i + 1)), 1));
    const { unit, columns } = columnsOf(range, items, true);
    expect(unit).toBe("week");
    expect(columns).toHaveLength(4);
    expect(columns.reduce((total, column) => total + column.sum, 0)).toBe(length);
    expect(columns[3].label).toBe(`22–${length}/${month + 1}`);
  });

  it("uses months for a year and years for longer, without empty ends", () => {
    const items = [item("2026-03-02", 5), item("2026-05-31", 7)];
    const year = columnsOf(rangeOf("this_year", undefined, new Date(2026, 5, 1)), items, true);
    expect(year.columns.map(({ label, sum }) => [label, sum])).toEqual([["T3", 5], ["T4", 0], ["T5", 7]]);
    const all = columnsOf(rangeOf("all_time", undefined, new Date(2026, 5, 1)), [item("2024-12-31", 3), ...items], true);
    expect(all.columns.map(({ label, sum }) => [label, sum])).toEqual([["2024", 3], ["2025", 0], ["2026", 12]]);
  });

  it("draws two weeks for a two week range that crosses a month", () => {
    const { columns } = columnsOf({ start: new Date(2026, 0, 28), end: new Date(2026, 1, 10) }, [item("2026-02-10", 9)], true);
    expect(columns.map(({ label, sum }) => [label, sum])).toEqual([["28/1–3/2", 0], ["4/2–10/2", 9]]);
  });
});

describe("spending categories", () => {
  it("sorts by amount and names the category behind a rise or a fall", () => {
    const now = byCategory([item("2026-12-01", 100), item("2026-12-02", 300, "Shopping")]);
    expect(now.map(({ id }) => id)).toEqual(["Shopping", "Food & Drink"]);
    expect(sumOf(now.flatMap(({ items }) => items))).toBe(400);
    expect(mainChange(now, byCategory([item("2026-11-01", 90)]), 310)).toBe("Shopping");
    // A category with nothing left this month still explains the fall
    expect(mainChange(now, byCategory([item("2026-11-01", 900, "Education")]), -500)).toBe("Education");
  });

  it("shortens money", () => {
    expect([shortMoney(610_000, true), shortMoney(12_500_000, true), shortMoney(12_500_000, false)]).toEqual(["610k", "12,5tr", "12.5M"]);
  });
});
