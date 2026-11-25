import type { Session } from "@supabase/supabase-js";
import { AuthTracker } from "@/lib/analytics/trackers";
import { isAnalyticsConsentGiven } from "@/lib/analytics/consent-gate";
import { supabaseClient } from "@/utility/supabaseClient";

/** Survives the full-page round trip to Google and back. Cleared when the tab closes. */
export const OAUTH_NEXT_STORAGE_KEY = "fairpay.oauth.next";

const AUTH_LOOP_PATHS = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/update-password",
]);

/**
 * Same-origin path only. Rejects protocol-relative and auth-page targets so a
 * crafted `?to=` cannot bounce the user off-site or back into the login form.
 */
export function isSafeInternalPath(path: string): boolean {
  if (path.length === 0 || path.length > 2048) return false;
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (path.includes("\\") || path.includes("://")) return false;
  for (let i = 0; i < path.length; i++) {
    const code = path.charCodeAt(i);
    if (code <= 31 || code === 127) return false;
  }

  const pathname = path.split(/[?#]/, 1)[0] ?? path;
  return !AUTH_LOOP_PATHS.has(pathname);
}

/** `?to=` written by Refine's CatchAllNavigate (`encodeURIComponent(pathname+search)`). */
export function readLoginNextPath(search: string): string | null {
  const to = new URLSearchParams(search).get("to");
  if (!to || !isSafeInternalPath(to)) return null;
  return to;
}

export function consumeOAuthNextPath(): string | null {
  try {
    const value = sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY);
    sessionStorage.removeItem(OAUTH_NEXT_STORAGE_KEY);
    if (!value || !isSafeInternalPath(value)) return null;
    return value;
  } catch {
    return null;
  }
}

function stashOAuthNextPath(path: string | null): void {
  try {
    if (path) sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, path);
    else sessionStorage.removeItem(OAUTH_NEXT_STORAGE_KEY);
  } catch {
    // Private mode / blocked storage: login still returns to the site root.
  }
}

type StartGoogleOAuthOptions = {
  intent?: "login" | "register";
  /** Defaults to the current page search (`?to=`). */
  search?: string;
  /** Defaults to `window.location.origin`. Must stay on the allow-listed origin. */
  origin?: string;
  assign?: (url: string) => void;
};

/**
 * Start Google OAuth as a full document navigation.
 *
 * Do not run this through Refine `useLogin` / `useRegister`. Those hooks call
 * `go()` to `?to=` or `redirectTo` after a successful mutation, and that
 * client-side navigation cancels `location.assign` before Google opens — the
 * page just reloads back onto login.
 *
 * `skipBrowserRedirect` keeps supabase-js from assigning the URL itself, so
 * the only navigation is the one below (nothing in between can replace it).
 */
export async function startGoogleOAuth(options: StartGoogleOAuthOptions = {}): Promise<void> {
  const search = options.search ?? window.location.search;
  const origin = options.origin ?? window.location.origin;
  const assign = options.assign ?? ((url: string) => window.location.assign(url));

  stashOAuthNextPath(readLoginNextPath(search));

  const { data, error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: origin,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    stashOAuthNextPath(null);
    throw error ?? new Error("Google sign-in did not return a redirect URL");
  }

  if (isAnalyticsConsentGiven()) {
    if (options.intent === "register") AuthTracker.register("oauth");
    else AuthTracker.login("oauth", "google");
  }

  assign(data.url);
}

export function redirectTargetAfterGoogle(session: Session | null, here: string): string | null {
  if (!session) return null;
  const next = consumeOAuthNextPath();
  if (!next || next === here) return null;
  return next;
}
