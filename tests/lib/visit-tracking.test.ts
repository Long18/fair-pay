import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetConsentCacheForTests, writeConsentState } from "@/lib/analytics/consent-gate";
import { SESSION_IDLE_MS } from "@/lib/journey-tracking/activity";

vi.mock("@/utility/supabaseClient", () => ({
  supabaseClient: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}));

function goTo(path: string) {
  window.history.pushState(null, "", path);
}

describe("visits", () => {
  let visibility: DocumentVisibilityState = "visible";
  let bodies: string[] = [];

  const setVisibility = (next: DocumentVisibilityState) => {
    visibility = next;
    document.dispatchEvent(new Event("visibilitychange"));
  };

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
    localStorage.clear();
    sessionStorage.clear();
    resetConsentCacheForTests();
    bodies = [];
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(String(init.body));
      return { ok: true, status: 200 };
    }));
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      value: (_url: string, body: string) => bodies.push(body) > 0,
    });
    goTo("/");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const starts = () =>
    bodies
      .map((body) => JSON.parse(body))
      .flatMap((payload) => payload.events.map((e: { event_name: string; properties: Record<string, unknown> }) => ({ ...e, session: payload.session.id })))
      .filter((e) => e.event_name === "session_started");

  it.each([true, false])("starts a new visit after 30 idle minutes (consent: %s)", async (experience) => {
    writeConsentState({ preferences: true, experience, marketing: false });
    const { journeyTracking } = await import("@/lib/journey-tracking/manager");
    const { anonymousTelemetry } = await import("@/lib/analytics/anonymous-telemetry");
    if (experience) journeyTracking.init();
    else anonymousTelemetry.init();
    await vi.advanceTimersByTimeAsync(3000);

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(3000);
    expect(starts()).toHaveLength(1);

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(SESSION_IDLE_MS);
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(3000);

    const all = starts();
    expect(all.map((e) => e.properties.start_reason)).toEqual(["opened", "resumed"]);
    expect(all[0].session).not.toBe(all[1].session);
    journeyTracking.stop();
    anonymousTelemetry.stop();
  });

  it.each([true, false])("does not track Insights and resumes on exit (experience: %s)", async (experience) => {
    goTo("/admin/insights?tab=live");
    writeConsentState({ preferences: true, experience, marketing: false });
    const { journeyTracking } = await import("@/lib/journey-tracking/manager");
    const { anonymousTelemetry } = await import("@/lib/analytics/anonymous-telemetry");
    journeyTracking.init();
    anonymousTelemetry.init();
    journeyTracking.pageView(window.location.href);
    journeyTracking.trackEvent({ event_name: "cta_click", event_category: "button", page_path: "/admin" });
    await vi.advanceTimersByTimeAsync(3000);
    expect(bodies).toHaveLength(0);
    goTo("/privacy");
    journeyTracking.pageView("/privacy");
    await vi.advanceTimersByTimeAsync(3000);
    expect(starts()).toHaveLength(1);
    const body = JSON.parse(bodies[0]);
    expect(body.session.experience_consent).toBe(experience);
    expect(body.session.viewport).toMatch(/^\d+x\d+$/);
    expect(body.session.timezone).toBeTruthy();
    expect(bodies[0]).not.toContain("insights");
    journeyTracking.stop();
    anonymousTelemetry.stop();
  });

  it("tells where the person came from", async () => {
    const { getPageSource, markNotificationClicked } = await import("@/lib/journey-tracking/page-source");
    expect(getPageSource()).toBe("direct");
    goTo("/debts/u1");
    expect(getPageSource()).toBe("home");
    goTo("/expenses/show/e1");
    expect(getPageSource()).toBe("person");
    expect(getPageSource()).toBe("person");
    markNotificationClicked();
    goTo("/expenses/show/e2");
    expect(getPageSource()).toBe("notification");
  });

  it("measures only the time a page is on screen", async () => {
    writeConsentState({ preferences: true, experience: false, marketing: false });
    const { journeyTracking } = await import("@/lib/journey-tracking/manager");
    const track = vi.spyOn(journeyTracking, "trackEvent").mockImplementation(() => {});
    const { startPageTime } = await import("@/lib/journey-tracking/page-time");
    const pageTime = startPageTime();

    await vi.advanceTimersByTimeAsync(4000);
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(60_000);
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(2000);
    pageTime.setPath("/debts/u1");
    pageTime.stop();

    expect(track.mock.calls.map(([e]) => [e.page_path, e.properties?.active_ms])).toEqual([["/", 4000], ["/", 2000]]);
  });
});
