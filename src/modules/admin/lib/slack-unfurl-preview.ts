/**
 * Admin OG Preview helpers for Slack Block Kit parity.
 * Re-exports pure api/_lib builders (no Node/signing/token deps).
 */
import { buildShareUnfurl } from "../../../../api/_lib/slack-blocks";
import type { SlackUnfurlAttachment } from "../../../../api/_lib/slack-blocks";
import type {
  ExpensePreviewDTO,
  GroupPreviewDTO,
  SharePreviewDTO,
} from "../../../../api/_lib/share-preview";
import {
  parseSlackShareUrl,
  SLACK_UNFURL_HOST,
  type ParsedShareUrl,
} from "../../../../api/_lib/slack-share-url";

export { buildShareUnfurl, parseSlackShareUrl };
export type { ParsedShareUrl, SharePreviewDTO, SlackUnfurlAttachment };

export type OgMetaLike = {
  title: string | null;
  description: string | null;
};

/** Amount segment at end of expense OG titles: "Lunch • 150.000 VND" */
const EXPENSE_AMOUNT_RE = /^(.*)\s+[•·]\s+(-?[\d.]+)\s+([A-Za-z]{3})\s*$/;

/** Group OG titles: "Trip · FairPay" */
const GROUP_TITLE_SUFFIX_RE = /\s+[·•]\s+FairPay\s*$/i;

/** Group OG descriptions: "5 members · …" */
const MEMBER_COUNT_RE = /^(\d+)\s+members?\b/i;

function parseExpenseAmount(
  title: string | null,
): { title: string; amount: number; currency: string } {
  const raw = (title || "").trim() || "FairPay Expense";
  const match = raw.match(EXPENSE_AMOUNT_RE);
  if (!match) {
    return { title: raw, amount: 0, currency: "VND" };
  }
  const amount = Number(match[2].replace(/\./g, ""));
  return {
    title: match[1].trim() || "FairPay Expense",
    amount: Number.isFinite(amount) ? amount : 0,
    currency: match[3].toUpperCase(),
  };
}

function parseGroupTitle(title: string | null): string {
  const raw = (title || "").trim();
  if (!raw || /^FairPay Group$/i.test(raw)) return "FairPay Group";
  return raw.replace(GROUP_TITLE_SUFFIX_RE, "").trim() || raw;
}

function parseMemberCount(description: string | null): number | null {
  if (!description) return null;
  const match = description.trim().match(MEMBER_COUNT_RE);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

/**
 * Approximate a SharePreviewDTO from allowlisted URL parse + fetched OG meta.
 * Enough for Admin DevTool Slack card parity (not a live DB load).
 */
export function previewDtoFromOgMeta(
  parsed: NonNullable<ParsedShareUrl>,
  meta: OgMetaLike,
): SharePreviewDTO {
  if (parsed.kind === "expense") {
    const { title, amount, currency } = parseExpenseAmount(meta.title);
    const dto: ExpensePreviewDTO = {
      kind: "expense",
      id: parsed.id,
      title,
      amount,
      currency,
      groupName: null,
      expenseDate: meta.description?.split("•")[0]?.trim() || null,
      settlementStatus: "unknown",
      openUrl: `https://${SLACK_UNFURL_HOST}/expenses/show/${parsed.id}`,
      status: "ok",
    };
    return dto;
  }

  const dto: GroupPreviewDTO = {
    kind: "group",
    id: parsed.id,
    title: parseGroupTitle(meta.title),
    memberCount: parseMemberCount(meta.description),
    openUrl: `https://${SLACK_UNFURL_HOST}/groups/show/${parsed.id}`,
    status: "ok",
  };
  return dto;
}

/** True when URL looks like a FairPay share/deep link Slack would see but may reject. */
export function looksLikeFairPayShareOrDeepLink(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return (
      /^\/share\//i.test(path) ||
      /^\/expenses\/show\//i.test(path) ||
      /^\/groups\/show\//i.test(path)
    );
  } catch {
    return false;
  }
}
