import { format, isSameDay, subDays } from "date-fns";
import type { TFunction } from "i18next";
import type { SlipItem } from "./slip/torn-slip";
import type { PaymentClaim } from "./types";

const DAY = 24 * 60 * 60 * 1000;
const ANSWERED = new Set(["short", "rejected", "cancelled"]);
/** More rows than this would push the buttons off a phone screen. */
const MAX_ROWS = 6;
export const REST_ROW = "rest";

export function claimTime(iso: string, t: TFunction) {
  const at = new Date(iso);
  const now = new Date();
  const time = format(at, "HH:mm");
  if (isSameDay(at, now)) return t("claims.todayAt", { time });
  if (isSameDay(at, subDays(now, 1))) return t("claims.yesterdayAt", { time });
  return t("claims.dayAt", { time, day: format(at, "dd/MM") });
}

export const parseAmount = (text: string) => Number(text.replace(/\D/g, "")) || 0;

/** The same two people always get the same print and the same tear. */
export const slipSeed = (a: string, b: string) => [a, b].sort().join("-");

/** The creditor gets a day to answer before the debtor can remind them, then once a day. */
export const canNudge = (claim: PaymentClaim, now = Date.now()) =>
  now - Math.max(Date.parse(claim.created_at), claim.reminded_at ? Date.parse(claim.reminded_at) : 0) > DAY;

/** Oldest rows stay as they are, the rest share one line at the bottom. */
export function foldRows(rows: SlipItem[], t: TFunction): SlipItem[] {
  if (rows.length <= MAX_ROWS + 1) return rows;
  const rest = rows.slice(MAX_ROWS);
  const kept = rest.filter((row) => !row.out);
  const counted = kept.length > 0 ? kept : rest;
  return [
    ...rows.slice(0, MAX_ROWS),
    {
      id: REST_ROW,
      label: t("claims.moreItems", { count: counted.length }),
      amount: counted.reduce((sum, row) => sum + row.amount, 0),
      out: kept.length === 0,
    },
  ];
}

export const claimRows = (claim: PaymentClaim, t: TFunction) =>
  foldRows(claim.items.map((item) => ({ id: item.split_id, label: item.description, amount: item.amount })), t);

/** What still matters between me and one person: open claims, and my last one if it left the debt open. */
export function claimsBetween(claims: PaymentClaim[], me: string, person: string) {
  const ours = claims.filter((c) => (c.from_id === me && c.to_id === person) || (c.from_id === person && c.to_id === me));
  const waiting = ours.filter((c) => c.status === "waiting");
  const myLast = ours.find((c) => c.from_id === me && c.status !== "withdrawn");
  return myLast && ANSWERED.has(myLast.status) ? [...waiting, myLast] : waiting;
}

/** Closing the question means "later": ask again tomorrow, not on every page. */
const laterKey = (id: string) => `fairpay:claim-later:${id}`;
export function putOff(id: string) {
  try {
    localStorage.setItem(laterKey(id), String(Date.now()));
  } catch {
    // Private mode: it is asked again on the next visit
  }
}
export function isPutOff(id: string) {
  try {
    const at = Number(localStorage.getItem(laterKey(id)));
    return at > 0 && isSameDay(at, Date.now());
  } catch {
    return false;
  }
}
