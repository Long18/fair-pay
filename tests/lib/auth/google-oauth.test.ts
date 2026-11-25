import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseClient } from "@/utility/supabaseClient";
import {
  OAUTH_NEXT_STORAGE_KEY,
  consumeOAuthNextPath,
  isSafeInternalPath,
  readLoginNextPath,
  redirectTargetAfterGoogle,
  startGoogleOAuth,
} from "@/lib/auth/google-oauth";

describe("isSafeInternalPath", () => {
  it("accepts in-app paths including query strings", () => {
    expect(isSafeInternalPath("/balances")).toBe(true);
    expect(isSafeInternalPath("/balances?src=email_reminder")).toBe(true);
    expect(isSafeInternalPath("/groups/show/abc")).toBe(true);
  });

  it("rejects off-site and auth-loop targets", () => {
    expect(isSafeInternalPath("https://evil.test")).toBe(false);
    expect(isSafeInternalPath("//evil.test")).toBe(false);
    expect(isSafeInternalPath("/\\evil.test")).toBe(false);
    expect(isSafeInternalPath("/login")).toBe(false);
    expect(isSafeInternalPath("/login?to=/balances")).toBe(false);
    expect(isSafeInternalPath("/register")).toBe(false);
    expect(isSafeInternalPath("")).toBe(false);
  });
});

describe("readLoginNextPath", () => {
  it("reads the decoded to param from CatchAllNavigate", () => {
    expect(readLoginNextPath("?to=%2Fbalances%3Fsrc%3Demail")).toBe("/balances?src=email");
  });

  it("drops unsafe targets", () => {
    expect(readLoginNextPath("?to=https%3A%2F%2Fevil.test")).toBeNull();
    expect(readLoginNextPath("?to=%2F%2Fevil.test")).toBeNull();
    expect(readLoginNextPath("")).toBeNull();
  });
});

describe("startGoogleOAuth", () => {
  const assign = vi.fn();

  beforeEach(() => {
    assign.mockReset();
    sessionStorage.clear();
    supabaseClient.auth.signInWithOAuth = vi.fn().mockResolvedValue({
      data: { url: "https://accounts.google.com/o/oauth2/v2/auth?state=1" },
      error: null,
    });
  });

  it("assigns the provider URL itself and does not let supabase navigate", async () => {
    await startGoogleOAuth({
      search: "?to=%2Fbalances",
      origin: "https://fairpay.test",
      assign,
    });

    expect(supabaseClient.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "https://fairpay.test",
        skipBrowserRedirect: true,
      },
    });
    expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=1");
    expect(sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY)).toBe("/balances");
  });

  it("does not assign or keep a next path when Google returns no URL", async () => {
    supabaseClient.auth.signInWithOAuth = vi.fn().mockResolvedValue({
      data: { url: null },
      error: { message: "provider disabled" },
    });

    await expect(
      startGoogleOAuth({
        search: "?to=%2Fbalances",
        origin: "https://fairpay.test",
        assign,
      }),
    ).rejects.toMatchObject({ message: "provider disabled" });

    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY)).toBeNull();
  });
});

describe("redirectTargetAfterGoogle", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("returns the stashed path once a session exists", () => {
    sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, "/balances?src=email");
    const session = { user: { id: "u" } } as NonNullable<Parameters<typeof redirectTargetAfterGoogle>[0]>;

    expect(redirectTargetAfterGoogle(session, "/")).toBe("/balances?src=email");
    expect(consumeOAuthNextPath()).toBeNull();
  });

  it("keeps the stash when the code exchange has not produced a session yet", () => {
    sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, "/balances");
    expect(redirectTargetAfterGoogle(null, "/")).toBeNull();
    expect(sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY)).toBe("/balances");
  });

  it("does not navigate when the user is already on the stashed path", () => {
    sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, "/balances");
    const session = { user: { id: "u" } } as NonNullable<Parameters<typeof redirectTargetAfterGoogle>[0]>;
    expect(redirectTargetAfterGoogle(session, "/balances")).toBeNull();
  });
});
