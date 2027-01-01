import type { AdminCapabilities } from "./access";

type Param = string | number | null | undefined;

export function adminPath(path: string, params: Record<string, Param> = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") search.set(key, String(value));
  }
  return search.size ? `${path}?${search}` : path;
}

/** Each kind of record has one home. Moderators have no People panes, so they get no link there. */
const HOMES = {
  user: { path: "/admin/people", tab: "users", needs: "canManagePeople" },
  group: { path: "/admin/people", tab: "groups", needs: "canManagePeople" },
  expense: { path: "/admin/transactions", tab: "expenses", needs: "canViewTransactions" },
  payment: { path: "/admin/transactions", tab: "payments", needs: "canViewTransactions" },
} as const satisfies Record<string, { path: string; tab: string; needs: keyof AdminCapabilities }>;

/** One look for a name that leads somewhere, on every admin page. */
export const RECORD_LINK_CLASS =
  "rounded-sm underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 outline-none transition-colors hover:text-primary hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring";

export type RecordKind = keyof typeof HOMES;

/** Null when there is nothing to open, or when this viewer may not open it. */
export function recordPath(kind: RecordKind, id: string | null | undefined, access: AdminCapabilities) {
  const { path, tab, needs } = HOMES[kind];
  return id && access[needs] ? adminPath(path, { tab, id }) : null;
}

export const journeyPath = (person: string, visit?: string | null) => adminPath("/admin/people/journey", { person, visit });
