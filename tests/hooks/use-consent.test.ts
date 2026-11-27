import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@/lib/analytics/consent-enforcement";
import { useConsent } from "@/hooks/use-consent";
import { resetConsentCacheForTests } from "@/lib/analytics/consent-gate";
import { JOURNEY_STORAGE_KEYS } from "@/lib/journey-tracking/session";
import { ATTRIBUTION_STORAGE_KEYS, captureAttributionFromUrl } from "@/lib/utm";

describe("useConsent", () => {
  beforeEach(() => {
    localStorage.clear();
    resetConsentCacheForTests();
    Reflect.deleteProperty(navigator, "globalPrivacyControl");
  });

  it("shows the banner with every category pre-selected while pending", () => {
    const { result } = renderHook(() => useConsent());

    expect(result.current.isConsentPending).toBe(true);
    expect(result.current.isConsentBannerVisible).toBe(true);
    expect(result.current.isConsentModalOpen).toBe(false);
    expect(result.current.choices).toEqual({ preferences: true, experience: true, marketing: true });
  });

  it("rejectAll turns off tracking but keeps preference cookies enabled", () => {
    const { result } = renderHook(() => useConsent());

    act(() => result.current.rejectAll());

    expect(result.current.isConsentModalOpen).toBe(false);
    expect(result.current.choices).toEqual({ preferences: true, experience: false, marketing: false });
    expect(result.current.isConsentRejected).toBe(true);
    expect(result.current.isExperienceAllowed).toBe(false);
  });

  it("confirmChoices saves partial toggles and wipes attribution when marketing is off", () => {
    const { result } = renderHook(() => useConsent());

    act(() => result.current.acceptAll());
    captureAttributionFromUrl({ href: "https://long-pay.vercel.app/?utm_source=zalo&utm_medium=dm", referrer: "" });
    expect(localStorage.getItem(ATTRIBUTION_STORAGE_KEYS.firstTouch)).not.toBeNull();

    act(() => result.current.confirmChoices({ preferences: true, experience: true, marketing: false }));

    expect(result.current.isExperienceAllowed).toBe(true);
    expect(result.current.isMarketingAllowed).toBe(false);
    expect(localStorage.getItem(ATTRIBUTION_STORAGE_KEYS.firstTouch)).toBeNull();
  });

  it("rejectAll drops analytics cookies and the journey id, and keeps the auth cookie", () => {
    document.cookie = "_ga=GA1.2.111.222; Path=/";
    document.cookie = "sb-auth-token=session; Path=/";
    localStorage.setItem(JOURNEY_STORAGE_KEYS.anonymousId, "anon-1");

    const gtag = vi.fn();
    Object.assign(window, { gtag });

    const { result } = renderHook(() => useConsent());
    act(() => result.current.rejectAll());

    expect(document.cookie).not.toContain("_ga");
    expect(document.cookie).toContain("sb-auth-token");
    expect(localStorage.getItem(JOURNEY_STORAGE_KEYS.anonymousId)).toBeNull();
    expect(gtag).toHaveBeenCalledWith("consent", "update", expect.objectContaining({
      analytics_storage: "denied",
      ad_storage: "denied",
    }));
  });

  it("keeps experience and marketing off when Global Privacy Control is on", () => {
    Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, value: true });
    const { result } = renderHook(() => useConsent());

    act(() => result.current.acceptAll());

    expect(result.current.isGlobalPrivacyControl).toBe(true);
    expect(result.current.choices.experience).toBe(true);
    expect(result.current.isExperienceAllowed).toBe(false);
    expect(result.current.isMarketingAllowed).toBe(false);
    expect(localStorage.getItem(ATTRIBUTION_STORAGE_KEYS.firstTouch)).toBeNull();
  });

  it("can be reopened to manage choices and shares state across hooks", () => {
    const first = renderHook(() => useConsent());
    const second = renderHook(() => useConsent());

    act(() => first.result.current.acceptAll());
    expect(second.result.current.isConsentModalOpen).toBe(false);

    act(() => second.result.current.openConsentModal());
    expect(first.result.current.isConsentModalOpen).toBe(true);
    expect(first.result.current.isConsentPending).toBe(false);

    act(() => first.result.current.closeConsentModal());
    expect(second.result.current.isConsentModalOpen).toBe(false);
  });
});
