import { beforeEach, describe, expect, it, vi } from "vitest";

const { stopSpy, initSpy } = vi.hoisted(() => ({
  stopSpy: vi.fn(),
  initSpy: vi.fn(),
}));

vi.mock("@/lib/journey-tracking/manager", () => ({
  journeyTracking: {
    stop: stopSpy,
    init: initSpy,
  },
}));

import "@/lib/analytics/consent-enforcement";
import {
  applyConsentEnforcement,
  REJECT_TRACKING_CHOICES,
} from "@/lib/analytics/consent-enforcement";
import { resetConsentCacheForTests, writeConsentState } from "@/lib/analytics/consent-gate";

describe("consent enforcement", () => {
  beforeEach(() => {
    localStorage.clear();
    resetConsentCacheForTests();
    stopSpy.mockClear();
    initSpy.mockClear();
    document.cookie = "";
  });

  it("stops journey tracking when the user declines analytics", () => {
    applyConsentEnforcement(REJECT_TRACKING_CHOICES);

    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(initSpy).not.toHaveBeenCalled();
  });

  it("runs automatically whenever consent is written", () => {
    writeConsentState(REJECT_TRACKING_CHOICES);

    expect(stopSpy).toHaveBeenCalled();
  });
});