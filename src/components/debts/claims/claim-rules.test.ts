import { beforeEach, describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import { canNudge, claimsBetween, foldRows, isPutOff, parseAmount, putOff, REST_ROW, slipSeed } from "./claim-rules";
import type { ClaimStatus, PaymentClaim } from "./types";

const t = ((key: string, args?: { count?: number }) => `${key}:${args?.count ?? ""}`) as unknown as TFunction;
const claim = (id: string, from_id: string, to_id: string, status: ClaimStatus) => ({ id, from_id, to_id, status }) as PaymentClaim;
const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `s${i}`, label: `Row ${i}`, amount: 10 }));

describe("claim rules", () => {
  beforeEach(() => localStorage.clear());

  it("reads typed amounts with separators and gives both sides the same print", () => {
    expect(parseAmount("1.250.000 đ")).toBe(1_250_000);
    expect(parseAmount("")).toBe(0);
    expect(slipSeed("b", "a")).toBe(slipSeed("a", "b"));
  });

  it("folds long lists without losing money", () => {
    expect(foldRows(rows(7), t)).toHaveLength(7);
    const folded = foldRows(rows(20), t);
    expect(folded).toHaveLength(7);
    expect(folded[6]).toMatchObject({ id: REST_ROW, label: "claims.moreItems:14", amount: 140, out: false });
    expect(folded.reduce((sum, row) => sum + row.amount, 0)).toBe(200);
  });

  it("counts only the kept rows in the folded line", () => {
    const some = foldRows(rows(9).map((row, i) => ({ ...row, out: i === 8 })), t);
    expect(some[6]).toMatchObject({ amount: 20, out: false });
    const none = foldRows(rows(9).map((row, i) => ({ ...row, out: i >= 6 })), t);
    expect(none[6]).toMatchObject({ amount: 30, out: true });
  });

  it("allows a reminder one day after sending, then once a day", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    const sent = (created_at: string, reminded_at: string | null = null) => ({ created_at, reminded_at }) as PaymentClaim;
    expect(canNudge(sent("2026-12-30T01:00:00Z"), now)).toBe(false);
    expect(canNudge(sent("2026-12-29T11:00:00Z"), now)).toBe(true);
    expect(canNudge(sent("2026-12-20T11:00:00Z", "2026-12-30T01:00:00Z"), now)).toBe(false);
  });

  it("shows waiting claims and my last one when it left the debt open", () => {
    const refused = claim("3", "me", "an", "rejected");
    const incoming = claim("4", "an", "me", "waiting");
    expect(claimsBetween([incoming, refused, claim("1", "me", "bo", "waiting")], "me", "an")).toEqual([incoming, refused]);
    // A newer confirmed one means the refusal is history
    expect(claimsBetween([claim("5", "me", "an", "confirmed"), refused], "me", "an")).toEqual([]);
  });

  it("asks again tomorrow after 'later'", () => {
    expect(isPutOff("1")).toBe(false);
    putOff("1");
    expect(isPutOff("1")).toBe(true);
    localStorage.setItem("fairpay:claim-later:1", String(Date.now() - 26 * 60 * 60 * 1000));
    expect(isPutOff("1")).toBe(false);
  });
});
