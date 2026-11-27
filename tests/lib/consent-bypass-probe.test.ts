import { describe, expect, it } from "vitest";
import {
  detectConsentBypass,
  findHardcodedTrackers,
  isNecessaryCookie,
  isTrackerSignal,
  trackerCookieNamesToClear,
} from "@/lib/analytics/consent-bypass-probe";

describe("consent bypass probe", () => {
  it("ignores strictly necessary cookies", () => {
    expect(isNecessaryCookie("sb-access-token")).toBe(true);
    expect(isNecessaryCookie("fairpay-consent:v2")).toBe(true);
    expect(isTrackerSignal("sb-access-token")).toBe(false);
    expect(isTrackerSignal("i18nextLng")).toBe(false);
  });

  it("flags cookies set before a choice as implicit consent", () => {
    const findings = detectConsentBypass([
      { phase: "before_choice", kind: "cookie", name: "_ga", value: "GA1.2.111" },
      { phase: "before_choice", kind: "cookie", name: "sb-auth-token", value: "session" },
    ]);

    expect(findings).toEqual([
      expect.objectContaining({ method: "implicit_consent", signal: "_ga" }),
    ]);
  });

  it("flags third-party tracker requests that survive reject", () => {
    const findings = detectConsentBypass([
      {
        phase: "after_reject",
        kind: "request",
        name: "https://www.google-analytics.com/g/collect?v=2",
      },
      {
        phase: "after_reject",
        kind: "request",
        name: "https://example.supabase.co/functions/v1/track-client-event",
      },
    ]);

    expect(findings).toEqual([expect.objectContaining({ method: "ignored_choice", signal: expect.stringContaining("google-analytics") })]);
  });

  it("flags the same cookie value returning after deletion", () => {
    const findings = detectConsentBypass([
      { phase: "after_reject", kind: "cookie", name: "_fbp", value: "fb.1.999" },
      { phase: "after_clear", kind: "cookie", name: "_fbp", value: "fb.1.999" },
    ]);

    expect(findings.map((finding) => finding.method)).toEqual(["ignored_choice", "cookie_respawn"]);
    expect(findings[1]?.detail).toContain("same value");
  });

  it("flags a recreated tracker cookie even when the value changes", () => {
    const findings = detectConsentBypass([
      { phase: "before_choice", kind: "cookie", name: "fairpay.journey.anonymous-id", value: "anon-old" },
      { phase: "after_clear", kind: "cookie", name: "fairpay.journey.anonymous-id", value: "anon-new" },
    ]);

    expect(findings.map((finding) => finding.method)).toEqual(["implicit_consent", "cookie_respawn"]);
    expect(findings[1]?.detail).toContain("recreated");
  });

  it("reports Global Privacy Control when tracking continues", () => {
    const findings = detectConsentBypass(
      [{ phase: "after_reject", kind: "request", name: "https://vitals.vercel-insights.com/view" }],
      { globalPrivacyControl: true },
    );

    expect(findings.map((finding) => finding.method)).toEqual(["ignored_choice", "gpc_ignored"]);
  });

  it("flags a tracker host hardcoded outside the consent gate", () => {
    const findings = findHardcodedTrackers([
      {
        path: "index.html",
        source: '<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>',
      },
      {
        path: "src/lib/analytics.ts",
        source: "if (!isExperienceConsentGiven()) return;\nconst src = 'https://www.googletagmanager.com/gtag/js';",
      },
    ]);

    expect(findings).toEqual([
      expect.objectContaining({
        method: "hardcoded_tracker",
        signal: "googletagmanager.com",
        detail: expect.stringContaining("index.html:1"),
      }),
    ]);
  });

  it("clears only the cookies for rejected categories", () => {
    expect(trackerCookieNamesToClear("_ga=1; _fbp=2; sb-auth-token=keep", {
      experience: false,
      marketing: true,
    })).toEqual(["_ga"]);

    expect(trackerCookieNamesToClear("_ga=1; _fbp=2", {
      experience: true,
      marketing: false,
    })).toEqual(["_fbp"]);
  });
});
