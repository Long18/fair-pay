import { isInsightsPath, isPrivateTrackingKey } from "../../../supabase/functions/_shared/tracking-privacy";
/**
 * First-party product telemetry when experience/marketing consent is off.
 * - Same Supabase track-client-event pipeline (admin journey views).
 * - No UTM/attribution, no third-party scripts, no persistent ad identifiers.
 * - Logged-in users are linked server-side via JWT; client only sends subject_key hash.
 */
import { isExperienceConsentGiven } from "@/lib/analytics/consent-gate";
import { currentBuildInfo } from "@/lib/build-info";
import { isAllowedTrackingEventName } from "@/lib/journey-tracking/allowed-events";
import { getDisplayMode, IdleClock } from "@/lib/journey-tracking/activity";
import { TrackingDelivery } from "@/lib/journey-tracking/delivery";
import type { TrackEventInput, TrackingRequestPayload, TrackingSessionPayload } from "@/lib/journey-tracking/types";
import { sanitizeTrackingPath, sanitizeTrackingReferrer } from "@/lib/journey-tracking/url";
import { pseudonymousSubjectKey } from "@/lib/analytics/pseudonym";
import { supabaseClient } from "@/utility/supabaseClient";

const SESSION_STORAGE_KEY = "fairpay.anon.telemetry.session";
const FLUSH_DELAY_MS = 2000;
const PAGE_DEDUP_MS = 750;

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

function sessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `anon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function deviceType(userAgent?: string | null): string | null {
  if (!userAgent) return null;
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return "tablet";
  if (/mobile|iphone|android/.test(ua)) return "mobile";
  return "desktop";
}

class AnonymousTelemetryManager {
  private active = false;
  private session: TrackingSessionPayload | null = null;
  private accessToken: string | null = null;
  private currentUserId: string | null = null;
  private subjectKey: string | null = null;
  private lastPageView: { path: string; at: number } | null = null;
  private currentPath: string | null = null;
  private idleClock = new IdleClock();
  private unsubscribeAuth: (() => void) | null = null;
  private delivery = new TrackingDelivery({
    delayMs: FLUSH_DELAY_MS,
    buildPayload: (events) => this.buildPayload(events),
    prepare: () => this.refreshAccessToken(),
  });

  init() {
    if (typeof window !== "undefined" && isInsightsPath(window.location.pathname)) return;
    if (this.active || typeof window === "undefined" || isExperienceConsentGiven()) return;

    this.startSession();
    this.active = true;

    supabaseClient.auth.getSession().then(({ data }) => {
      this.accessToken = data.session?.access_token ?? null;
      if (data.session?.user?.id) void this.identify(data.session.user.id);
    }).catch(() => {});

    const { data: authListener } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      this.accessToken = session?.access_token ?? null;
      if (session?.user?.id) void this.identify(session.user.id);
      else this.clearUser();
    });
    this.unsubscribeAuth = () => authListener.subscription.unsubscribe();

    document.addEventListener("visibilitychange", this.handleVisibility);
    window.addEventListener("pagehide", this.handlePageHide);

    this.idleClock.touch();
    this.trackSessionStart("opened");
  }

  private startSession() {
    const landingPath = sanitizeTrackingPath(window.location.href, window.location.origin);
    const id = sessionId();

    this.session = {
      id,
      anonymous_id: id,
      started_at: new Date().toISOString(),
      landing_path: landingPath,
      landing_referrer: sanitizeTrackingReferrer(document.referrer),
      entry_link: landingPath,
      locale: navigator.language ?? null,
      device_type: deviceType(navigator.userAgent),
    };

    try {
      // Without Experience consent the visitor id lasts only for this tab.
      this.session.anonymous_id = window.sessionStorage.getItem(SESSION_STORAGE_KEY) || id;
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, this.session.anonymous_id);
    } catch {
      // sessionStorage may be unavailable
    }
  }

  private trackSessionStart(reason: "opened" | "resumed") {
    this.trackEvent({
      event_name: "session_started",
      event_category: "session",
      page_path: window.location.href,
      flow_name: "session",
      step_name: "start",
      properties: { start_reason: reason, display_mode: getDisplayMode() },
    });
  }

  /** The app stayed open and the person came back later: that is a new visit. */
  private resumeIfIdle() {
    if (isInsightsPath(window.location.pathname)) return;
    if (!this.idleClock.touch()) return;
    this.delivery.flushOnLeave();
    this.startSession();
    this.trackSessionStart("resumed");
    this.lastPageView = null;
    this.pageView(window.location.href);
  }

  stop() {
    if (!this.active) return;
    this.delivery.flushOnLeave();
    this.delivery.clear();
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
    this.active = false;
    this.currentPath = null;
    this.session = null;
    this.currentUserId = null;
    this.subjectKey = null;
    this.lastPageView = null;

    if (typeof window !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibility);
      window.removeEventListener("pagehide", this.handlePageHide);
      try {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }

  async identify(userId: string) {
    if (!this.active || isExperienceConsentGiven()) return;
    this.currentUserId = userId;
    this.subjectKey = await pseudonymousSubjectKey(userId);
    void this.delivery.flush();
  }

  clearUser() {
    // Still signed in here: what is queued belongs to the user who is leaving.
    const hadUser = this.currentUserId !== null;
    if (hadUser) this.delivery.flushOnLeave();
    this.currentUserId = null;
    this.subjectKey = null;
    this.accessToken = null;
    if (hadUser && this.active) {
      this.startSession();
      this.trackSessionStart("opened");
    }
  }

  pageView(path: string, properties?: Record<string, unknown>) {
    if (isInsightsPath(path)) return;
    if (!this.active) this.init();
    if (!this.active || isExperienceConsentGiven()) return;

    const normalizedPath = sanitizeTrackingPath(path, window.location.origin);
    const now = Date.now();
    if (
      this.lastPageView &&
      this.lastPageView.path === normalizedPath &&
      now - this.lastPageView.at < PAGE_DEDUP_MS
    ) {
      return;
    }

    this.trackEvent({
      event_name: "page_view",
      event_category: "navigation",
      page_path: normalizedPath,
      properties,
    });
    this.lastPageView = { path: normalizedPath, at: now };
    this.currentPath = normalizedPath;
  }

  trackEvent(input: TrackEventInput) {
    if (isInsightsPath(input.page_path) || isInsightsPath(window.location.pathname)) return;
    if (!isAllowedTrackingEventName(input.event_name)) {
      if (import.meta.env.DEV) {
        console.warn(`[AnonymousTelemetry] Event not allowlisted: ${input.event_name}`);
      }
      return;
    }

    if (isExperienceConsentGiven()) return;

    if (!this.active) this.init();
    if (!this.active || !this.session) return;
    // Leaving a page is not coming back to it
    if (input.event_name !== "page_engaged") this.resumeIfIdle();

    const pagePath = sanitizeTrackingPath(input.page_path, window.location.origin);
    const event: TrackEventInput = {
      ...input,
      page_path: pagePath,
      referrer_path: input.referrer_path ?? this.currentPath,
      properties: this.sanitizeProperties({
        privacy_tier: "pseudonymous",
        ...(input.properties ?? {}),
        subject_key: this.subjectKey ?? undefined,
        user_state: this.currentUserId ? "authenticated" : "anonymous",
        app_version: currentBuildInfo.version,
        app_channel: currentBuildInfo.channel,
        commit_sha: currentBuildInfo.commitSha ?? undefined,
      }),
      occurred_at: input.occurred_at ?? new Date().toISOString(),
    };

    this.delivery.enqueue(event);
  }

  private sanitizeProperties(input?: Record<string, unknown>): Record<string, unknown> | undefined {
    if (!input) return undefined;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (!key || isPrivateTrackingKey(key) || BLOCKED_PROPERTY_KEYS.has(key.toLowerCase()) || value === null || value === undefined) continue;
      if (typeof value === "string") out[key] = value.slice(0, 255);
      else if (typeof value === "number" || typeof value === "boolean") out[key] = value;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }

  private buildPayload(events: TrackEventInput[]): TrackingRequestPayload | null {
    if (!this.session) return null;
    return {
      session: this.session,
      events,
      access_token: this.accessToken,
      attribution: { first_touch: null, last_touch: null },
    };
  }

  /** getSession renews an expired sign-in, so a visit after a long break keeps its owner. */
  private async refreshAccessToken() {
    const { data } = await supabaseClient.auth.getSession().catch(() => ({ data: { session: null } }));
    if (data.session) this.accessToken = data.session.access_token;
  }

  private handleVisibility = () => {
    if (document.visibilityState === "hidden") this.delivery.flushOnLeave();
    else this.resumeIfIdle();
  };

  private handlePageHide = () => {
    this.delivery.flushOnLeave();
  };
}

export const anonymousTelemetry = new AnonymousTelemetryManager();
