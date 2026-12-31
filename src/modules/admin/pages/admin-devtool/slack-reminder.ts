import { supabaseClient } from "@/utility/supabaseClient";
import { buildTrackedUrl } from "@/lib/utm";
import { getAdminLocale } from "../../i18n";
import type { AdminT } from "./types";

export interface SlackReminder {
  people: number;
  token?: string;
  /** The latest reminder taken to Slack for the same filter, while its picture is still up. */
  last?: { token: string; opened_at: string } | null;
}

const TEXT_KEY = "fairpay:slack-message";
const PUBLIC_ORIGIN = "https://long-pay.vercel.app";

export async function createSlackReminder(userIds: string[], scope: string): Promise<SlackReminder> {
  const { data, error } = await supabaseClient.rpc("admin_create_slack_reminder", { p_user_ids: userIds, p_scope: scope });
  if (error) throw error;
  return data as SlackReminder;
}

export async function updateSlackReminder(token: string, action: "opened" | "closed"): Promise<void> {
  const { error } = await supabaseClient.rpc("admin_update_slack_reminder", { p_token: token, p_action: action });
  if (error) throw error;
}

export function reminderPicturePath(token: string, language: string): string {
  return `/api/og/reminder?t=${token}${language.startsWith("en") ? "&lang=en" : ""}`;
}

/** Slack reads the picture and the link from outside, so they can't point at a local app. */
function publicOrigin(): string {
  return window.location.protocol === "https:" ? window.location.origin : PUBLIC_ORIGIN;
}

/** The month the reminder goes out, in Vietnam: "tháng 12" or "December". */
export function reminderMonth(language: string, now = new Date()): string {
  const locale = getAdminLocale(language);
  const month = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "Asia/Ho_Chi_Minh" }).format(now);
  // Browsers differ on "Tháng 12" and "tháng 12"; it sits mid-sentence here.
  return locale === "vi-VN" ? month.toLowerCase() : month;
}

/** The admin's own wording, or "" while they use the original. */
export function readSlackText(): string {
  try {
    return localStorage.getItem(TEXT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberSlackText(text: string): void {
  try {
    if (text.trim()) localStorage.setItem(TEXT_KEY, text);
    else localStorage.removeItem(TEXT_KEY);
  } catch {
    // Without storage the wording only lasts until the dialog closes.
  }
}

/** Slack's markup for what was typed: first line bold, a real @channel, the month filled in. */
export function toSlackText(text: string, language: string): string {
  const [title, ...rest] = text
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/@(channel|here)\b/g, "<!$1>")
    .replaceAll("{month}", reminderMonth(language))
    .split("\n");
  return [title.includes("*") ? title : `*${title.trim()}*`, ...rest].join("\n");
}

/**
 * Only the picture can change once the message is sent, so the original words name
 * nobody and stay true after everyone has paid. The title is a section, not a header:
 * a header is plain text, where @channel would notify nobody.
 * No app answers the button: the page still opens, but Slack may show a small warning beside it.
 */
export function buildSlackMessage(token: string, language: string, tAdmin: AdminT, text = "") {
  const origin = publicOrigin();
  // Home is where a signed-in person sees whom they owe.
  const url = buildTrackedUrl({
    baseUrl: `${origin}/`,
    source: "slack",
    medium: "chat",
    campaign: "debt_reminder",
    content: "open_balances",
  });
  return {
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: toSlackText(text.trim() || tAdmin("devtool.slack.messageText"), language) } },
      { type: "image", image_url: `${origin}${reminderPicturePath(token, language)}`, alt_text: tAdmin("devtool.slack.messageAlt") },
      {
        type: "actions",
        elements: [{ type: "button", action_id: "open_fairpay", style: "primary", text: { type: "plain_text", text: tAdmin("devtool.slack.messageButton") }, url }],
      },
    ],
  };
}

/**
 * Block Kit Builder opens with the message already filled in, as the person signed in to Slack
 * in this browser. Without a workspace id Slack uses theirs; no app or admin approval is involved.
 */
export function buildSlackBuilderUrl(message: unknown): string {
  return `https://app.slack.com/block-kit-builder/#${encodeURIComponent(JSON.stringify(message))}`;
}
