import type { LogicalFilter } from "@refinedev/core";
import { normalizeSearchText } from "@/lib/search-utils";
import { supabaseClient } from "@/utility/supabaseClient";
import type { InviteEmailResponse } from "./types";

export type RelationOne<T> = T | T[] | null | undefined;

export const ADMIN_PEOPLE_RENDER_TIME = Date.now();

export const PEOPLE_PAGE_SIZES = [10, 25, 50] as const;
export const PEOPLE_DEFAULT_PAGE_SIZE = 25;

/** Space the page needs around a People list, so the list ends where the window ends. */
export function peopleListOffset(hasChips: boolean) {
  return hasChips ? { phone: "20.75rem", wide: "18.25rem" } : { phone: "18.5rem", wide: "16rem" };
}

/** Column meta. The pane opens beside the table from xl up, below that it covers the table. */
export const HIDDEN_BESIDE_PANE = { className: "xl:hidden" };

/** Keeps the search box and the buttons on one row on phones. */
export const PEOPLE_TOOLBAR_CLASS =
  "max-sm:flex-row max-sm:items-center max-sm:[&>div:last-child]:w-auto max-sm:[&>div:last-child]:shrink-0 max-sm:[&>div:last-child]:flex-nowrap";

const SAME_LETTER = ["aàáảãạăằắẳẵặâầấẩẫậ", "eèéẻẽẹêềếểễệ", "iìíỉĩị", "oòóỏõọôồốổỗộơờớởỡợ", "uùúủũụưừứửữự", "yỳýỷỹỵ", "dđ"];

/** Filter for the whole table, not one page: matches names with or without Vietnamese accents. */
export function nameContains(field: string, term: string) {
  const value = Array.from(normalizeSearchText(term.trim()), (letter) => {
    const group = SAME_LETTER.find((letters) => letters.startsWith(letter));
    return group ? `[${group}]` : letter.replace(/[\\^$.*+?()[\]{}|]/, "\\$&");
  }).join("");
  // PostgREST's `~*`. Refine passes operators it does not know straight through.
  return { field, operator: "imatch", value } as unknown as LogicalFilter;
}

export function formatSystemRole(role: "admin" | "moderator" | "user", userLabel: string) {
  if (role === "admin") return "Admin";
  if (role === "moderator") return "Moderator";
  return userLabel;
}

export function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function relationOne<T>(value: RelationOne<T>): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export const FRIENDSHIP_STATUS = {
  accepted: { labelKey: "status.accepted", className: "bg-[var(--status-success-bg)] text-[var(--status-success-foreground)]" },
  pending: { labelKey: "status.pending", className: "bg-[var(--status-warning-bg)] text-[var(--status-warning-foreground)]" },
  rejected: { labelKey: "status.rejected", className: "bg-[var(--status-error-bg)] text-[var(--status-error-foreground)]" },
} as const;

export async function sendInviteEmails(emails: string[], inviterName?: string): Promise<InviteEmailResponse> {
  const { data, error } = await supabaseClient.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error("admin-session-missing");
  }

  const response = await fetch("/api/admin/email/send-invite", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify({
      emails,
      inviter_name: inviterName,
    }),
  });

  const raw = await response.text();
  const payload = raw ? (JSON.parse(raw) as InviteEmailResponse) : { success: response.ok };

  if (!response.ok || payload.success === false) {
    throw new Error(payload.error || payload.message || `HTTP ${response.status}`);
  }

  return payload;
}
