import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetConsentCacheForTests, writeConsentState } from "@/lib/analytics/consent-gate";

vi.mock("@/utility/supabaseClient", () => ({
  supabaseClient: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}));

describe("anonymous telemetry", () => {
  beforeEach(async () => {
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
    resetConsentCacheForTests();
    writeConsentState({ preferences: true, experience: false, marketing: false });
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
    global.fetch = vi.fn().mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends pseudonymous page_view when experience consent is off", async () => {
    const { anonymousTelemetry } = await import("@/lib/analytics/anonymous-telemetry");
    anonymousTelemetry.init();
    anonymousTelemetry.pageView("/dashboard");

    await new Promise((resolve) => setTimeout(resolve, 2100));

    expect(global.fetch).toHaveBeenCalled();
    const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0] ?? [];
    const body = JSON.parse(String(init?.body));
    const pageView = body.events.find((event: { event_name: string }) => event.event_name === "page_view");
    expect(pageView).toBeDefined();
    expect(pageView.properties.privacy_tier).toBe("pseudonymous");
    expect(body.attribution).toEqual({ first_touch: null, last_touch: null });

    anonymousTelemetry.stop();
  });
});
