import { supabaseClient } from "@/utility/supabaseClient";
import { buildTrackedUrl } from "@/lib/utm";
import type { AdminT } from "./types";

export interface SlackReminder {
  people: number;
  token?: string;
  /** The latest reminder taken to Slack for the same filter, while its picture is still up. */
  last?: { token: string; opened_at: string } | null;
}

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

/**
 * Only the picture can change once the message is sent, so the words name nobody
 * and stay true after everyone has paid. All text is plain, so nothing needs escaping.
 * No app answers the button: the page still opens, but Slack may show a small warning beside it.
 */
export function buildSlackMessage(token: string, language: string, tAdmin: AdminT) {
  const origin = publicOrigin();
  const plain = (key: string) => ({ type: "plain_text", text: tAdmin(`devtool.slack.${key}`) });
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
      { type: "header", text: plain("messageTitle") },
      { type: "section", text: plain("messageBody") },
      { type: "image", image_url: `${origin}${reminderPicturePath(token, language)}`, alt_text: tAdmin("devtool.slack.messageAlt") },
      { type: "actions", elements: [{ type: "button", action_id: "open_fairpay", style: "primary", text: plain("messageButton"), url }] },
      { type: "context", elements: [plain("messageNote")] },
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
