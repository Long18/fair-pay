import { isInsightsPath, isPrivateTrackingKey } from "../../../supabase/functions/_shared/tracking-privacy";
import { anonymousTelemetry } from "@/lib/analytics/anonymous-telemetry";
import { isExperienceConsentGiven } from "@/lib/analytics/consent-gate";
import { currentBuildInfo } from "@/lib/build-info";
import { captureAttributionFromUrl, getAttributionEventProperties, getCurrentAttributionContext } from "@/lib/utm";
import { supabaseClient } from "@/utility/supabaseClient";
import { getTrackedElementPayload } from "./dom";
import {
  bootstrapJourneySession,
  clearJourneyStorage,
  JOURNEY_STORAGE_KEYS,
  resetJourneySession,
  toTrackingSessionPayload,
} from "./session";
import type { JourneySessionContext, TrackEventInput, TrackingRequestPayload } from "./types";
import { getDisplayMode, IdleClock } from "./activity";
import { TrackingDelivery } from "./delivery";
import { sanitizeTrackingPath } from "./url";

const BLOCKED_PROPERTY_KEYS = new Set([
  "access_token",
  "refresh_token",
  "password",
  "email",
  "comment",
  "comment_text",
  "note",
  "message",
  "content",
  "description",
  "token",
  "amount",
]);

const FLUSH_DELAY_MS = 1500;
const PAGE_VIEW_DEDUP_WINDOW_MS = 750;

function sanitizeProperties(input?: Record<string, unknown>, depth = 0): Record<string, unknown> | undefined {
  if (!input || depth > 2) return undefined;

  const sanitized: Record<string, unknown> = {};

  for (const [rawKey, rawValue] of Object.entries(input)) {
    const key = rawKey.trim();
    if (!key || isPrivateTrackingKey(key) || BLOCKED_PROPERTY_KEYS.has(key.toLowerCase()) || rawValue === null || rawValue === undefined) {
      continue;
    }

    if (typeof rawValue === "string") {
      sanitized[key] = rawValue.slice(0, 255);
      continue;
    }

    if (typeof rawValue === "number" || typeof rawValue === "boolean") {
      sanitized[key] = rawValue;
      continue;
    }

    if (Array.isArray(rawValue)) {
      sanitized[key] = rawValue
        .filter((value) => ["string", "number", "boolean"].includes(typeof value))
        .slice(0, 20)
        .map((value) => (typeof value === "string" ? value.slice(0, 255) : value));
      continue;
    }

    if (typeof rawValue === "object") {
      sanitized[key] = sanitizeProperties(rawValue as Record<string, unknown>, depth + 1) ?? {};
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

class JourneyTrackingManager {
  private initialized = false;
  private isInitializing = false;
  private session: JourneySessionContext | null = null;
  private currentPath = "/";
  private lastPagePath: string | null = null;
  private currentUserId: string | null = null;
  private accessToken: string | null = null;
  private lastPageView: { path: string; at: number } | null = null;
  private idleClock = new IdleClock();
  private unsubscribeAuth: (() => void) | null = null;
  private delivery = new TrackingDelivery({
    delayMs: FLUSH_DELAY_MS,
    buildPayload: (events) => this.buildPayload(events),
    prepare: () => this.refreshAccessToken(),
  });

  init() {
    if (typeof window !== "undefined" && isInsightsPath(window.location.pathname)) return;
    if (this.initialized || this.isInitializing || typeof window === "undefined") return;
    if (!isExperienceConsentGiven()) return;

    this.isInitializing = true;

    try {
      captureAttributionFromUrl({
        href: window.location.href,
        referrer: document.referrer,
      });

      this.session = bootstrapJourneySession({
        localStorage: window.localStorage,
        sessionStorage: window.sessionStorage,
        href: window.location.href,
        referrer: document.referrer,
        locale: navigator.language,
        userAgent: navigator.userAgent,
      });
      this.currentPath = sanitizeTrackingPath(window.location.href, window.location.origin);
      this.lastPagePath = window.sessionStorage.getItem(JOURNEY_STORAGE_KEYS.lastPath);

      document.addEventListener("click", this.handleDocumentClick, true);
      window.addEventListener("pagehide", this.handlePageHide);
      document.addEventListener("visibilitychange", this.handleVisibilityChange);

      const { data: authListener } = supabaseClient.auth.onAuthStateChange((_event, session) => {
        this.accessToken = session?.access_token ?? null;
        if (session?.user) {
          this.currentUserId = session.user.id;
        }
      });
      this.unsubscribeAuth = () => authListener.subscription.unsubscribe();

      this.initialized = true;
      this.idleClock.touch();
      this.trackSessionStart("opened");
    } finally {
      this.isInitializing = false;
    }
  }

  identify(userId: string) {
    if (!isExperienceConsentGiven()) {
      void anonymousTelemetry.identify(userId);
      return;
    }
    this.init();
    this.currentUserId = userId;
    void this.delivery.flush();
  }

  clearUser() {
    if (!isExperienceConsentGiven()) {
      anonymousTelemetry.clearUser();
      return;
    }
    this.init();
    if (typeof window === "undefined" || !this.session) return;

    // Still signed in here: what is queued belongs to the user who is leaving.
    this.delivery.flushOnLeave();
    this.currentUserId = null;
    this.accessToken = null;
    this.startNewSession();
    this.trackSessionStart("opened");
    this.lastPagePath = null;
  }

  private startNewSession() {
    if (!this.session) return;
    this.session = resetJourneySession({
      sessionStorage: window.sessionStorage,
      href: window.location.href,
      referrer: document.referrer,
      locale: navigator.language,
      userAgent: navigator.userAgent,
      anonymousId: this.session.anonymousId,
    });
    this.currentPath = sanitizeTrackingPath(window.location.href, window.location.origin);
  }

  /** The app stayed open and the person came back later: that is a new visit. */
  private resumeIfIdle() {
    if (isInsightsPath(window.location.pathname)) return;
    if (!this.idleClock.touch() || !this.session) return;
    this.delivery.flushOnLeave();
    this.startNewSession();
    this.trackSessionStart("resumed");
    this.lastPageView = null;
    this.pageView(window.location.href);
  }

  private trackSessionStart(reason: "opened" | "resumed") {
    this.trackEvent({
      event_name: "session_started",
      event_category: "session",
      page_path: this.currentPath,
      flow_name: "session",
      step_name: "start",
      properties: { start_reason: reason, display_mode: getDisplayMode() },
    });
  }

  /** Drops listeners, the queued batch, and stored journey ids after Reject. */
  stop() {
    this.delivery.clear();
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
    this.session = null;
    this.initialized = false;
    this.isInitializing = false;
    this.lastPageView = null;
    this.lastPagePath = null;
    this.currentUserId = null;

    if (typeof window === "undefined") return;

    document.removeEventListener("click", this.handleDocumentClick, true);
    window.removeEventListener("pagehide", this.handlePageHide);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);

    clearJourneyStorage(window.localStorage, window.sessionStorage);
  }

  pageView(path: string, properties?: Record<string, unknown>) {
    if (isInsightsPath(path)) return;
    if (!isExperienceConsentGiven()) {
      anonymousTelemetry.pageView(path, properties);
      return;
    }
    this.init();
    captureAttributionFromUrl({
      href: window.location.href,
      referrer: document.referrer,
    });
    const normalizedPath = sanitizeTrackingPath(path, window.location.origin);
    const now = Date.now();

    if (
      this.lastPageView &&
      this.lastPageView.path === normalizedPath &&
      now - this.lastPageView.at < PAGE_VIEW_DEDUP_WINDOW_MS
    ) {
      return;
    }

    const referrerPath = this.currentPath || this.lastPagePath;
    this.trackEvent({
      event_name: "page_view",
      event_category: "navigation",
      page_path: normalizedPath,
      referrer_path: referrerPath,
      properties,
    });

    this.lastPageView = { path: normalizedPath, at: now };
    this.lastPagePath = this.currentPath;
    this.currentPath = normalizedPath;
    window.sessionStorage.setItem(JOURNEY_STORAGE_KEYS.lastPath, normalizedPath);
  }

  /** Never throws: a tracking problem must not break a payment or an undo. */
  trackEvent(input: TrackEventInput) {
    if (isInsightsPath(input.page_path) || isInsightsPath(window.location.pathname)) return;
    try {
      this.record(input);
    } catch (error) {
      console.warn("[Tracking] Could not record", input.event_name, error);
    }
  }

  private record(input: TrackEventInput) {
    if (!isExperienceConsentGiven()) {
      anonymousTelemetry.trackEvent(input);
      return;
    }
    this.init();
    // Leaving a page is not coming back to it
    if (input.event_name !== "page_engaged") this.resumeIfIdle();
    const pagePath = sanitizeTrackingPath(input.page_path, window.location.origin);
    const referrerPath = input.referrer_path === undefined
      ? this.currentPath
      : input.referrer_path
        ? sanitizeTrackingPath(input.referrer_path, window.location.origin)
        : null;

    const event: TrackEventInput = {
      ...input,
      page_path: pagePath,
      referrer_path: referrerPath,
      properties: sanitizeProperties({
        ...getAttributionEventProperties(),
        ...(input.properties ?? {}),
        app_version: currentBuildInfo.version,
        app_channel: currentBuildInfo.channel,
        commit_sha: currentBuildInfo.commitSha ?? undefined,
        user_state: this.currentUserId ? "authenticated" : "anonymous",
      }),
      occurred_at: input.occurred_at ?? new Date().toISOString(),
    };

    this.delivery.enqueue(event);
  }

  trackFormView(flowName: string, stepName: string, pagePath = window.location.pathname) {
    this.trackEvent({
      event_name: "form_step_view",
      event_category: "form",
      page_path: pagePath,
      flow_name: flowName,
      step_name: stepName,
      target_type: "form",
      target_key: `${flowName}:${stepName}`,
    });
  }

  private buildPayload(events: TrackEventInput[]): TrackingRequestPayload | null {
    if (!this.session || !isExperienceConsentGiven()) return null;
    return {
      session: toTrackingSessionPayload(this.session),
      events,
      access_token: this.accessToken,
      attribution: getCurrentAttributionContext(),
    };
  }

  /** getSession renews an expired sign-in, so a visit after a long break keeps its owner. */
  private async refreshAccessToken() {
    const { data } = await supabaseClient.auth.getSession().catch(() => ({ data: { session: null } }));
    if (data.session) this.accessToken = data.session.access_token;
  }

  private handleDocumentClick = (event: MouseEvent) => {
    const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("[data-track-id]") : null;
    if (!target) return;

    const payload = getTrackedElementPayload(target);
    if (!payload) return;

    this.trackEvent({
      event_name: payload.eventName,
      event_category: payload.eventCategory,
      page_path: this.currentPath,
      target_type: payload.targetType,
      target_key: payload.targetKey,
      flow_name: payload.flowName,
      step_name: payload.stepName,
      properties: payload.properties,
    });
  };

  private handlePageHide = () => {
    this.delivery.flushOnLeave();
  };

  private handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") this.delivery.flushOnLeave();
    else this.resumeIfIdle();
  };
}

export const journeyTracking = new JourneyTrackingManager();
