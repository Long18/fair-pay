import { supabaseClient } from "@/utility/supabaseClient";
import { buildTrackedUrl } from "@/lib/utm";
import type { AdminT } from "./types";

export interface SlackWorkspace {
  id: string;
  name: string;
}

export interface SlackReminder {
  people: number;
  token?: string;
  /** The latest reminder taken to Slack for the same filter, while its picture is still up. */
  last?: { token: string; opened_at: string } | null;
}

const DEFAULT_WORKSPACES: SlackWorkspace[] = [{ id: "T09CFNUFL", name: "Amanotes" }];
const STORAGE_KEY = "fairpay:slack-workspaces";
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

const escapeMrkdwn = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Only the picture can change once the message is sent, so the words name nobody
 * and stay true after everyone has paid. The link is text because a Block Kit
 * button needs an app behind it.
 */
export function buildSlackMessage(token: string, language: string, tAdmin: AdminT) {
  const origin = publicOrigin();
  const link = buildTrackedUrl({
    baseUrl: `${origin}/dashboard`,
    source: "slack",
    medium: "chat",
    campaign: "debt_reminder",
    content: "open_balances",
  });
  return {
    blocks: [
      { type: "header", text: { type: "plain_text", text: tAdmin("devtool.slack.messageTitle") } },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `${escapeMrkdwn(tAdmin("devtool.slack.messageBody"))}\n<${escapeMrkdwn(link)}|${escapeMrkdwn(tAdmin("devtool.slack.messageLink"))}>`,
        },
      },
      { type: "image", image_url: `${origin}${reminderPicturePath(token, language)}`, alt_text: tAdmin("devtool.slack.messageAlt") },
      { type: "context", elements: [{ type: "mrkdwn", text: escapeMrkdwn(tAdmin("devtool.slack.messageNote")) }] },
    ],
  };
}

/** Block Kit Builder opens with the message already filled in; the channel is picked there. */
export function buildSlackBuilderUrl(workspaceId: string, message: unknown): string {
  return `https://app.slack.com/block-kit-builder/${workspaceId}#${encodeURIComponent(JSON.stringify(message))}`;
}

/** Takes a workspace id, or any Slack address that contains one. */
export function parseWorkspaceId(input: string): string | null {
  return input.match(/(?:^|\/)([TE][A-Z0-9]{7,14})(?=$|[/?#])/)?.[1] ?? null;
}

/** The workspace used last comes first. */
export function readWorkspaces(): SlackWorkspace[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as SlackWorkspace[];
    const valid = saved.filter((item) => typeof item?.name === "string" && parseWorkspaceId(String(item.id)) === item.id);
    return [...valid, ...DEFAULT_WORKSPACES.filter((item) => !valid.some((other) => other.id === item.id))];
  } catch {
    return DEFAULT_WORKSPACES;
  }
}

export function rememberWorkspace(workspace: SlackWorkspace): SlackWorkspace[] {
  const next = [workspace, ...readWorkspaces().filter((item) => item.id !== workspace.id)];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Without storage the choice only lasts until the dialog closes.
  }
  return next;
}
