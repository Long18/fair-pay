import { describe, expect, it, vi } from "vitest";
import {
  change,
  dailySeries,
  groupVisitors,
  isTodayOrYesterday,
  liveNow,
  rate,
  returning,
  selectedGuests,
  storySteps,
  visibleVisitors,
  type Daily,
  type Filters,
  type Visit,
  type Visitor,
} from "@/modules/admin/pages/admin-insights/model";
import { isPublicIp, visitContext } from "../../../supabase/functions/track-client-event/visit-context";
import { isInsightsPath, isPrivateTrackingKey } from "../../../supabase/functions/_shared/tracking-privacy";

const headers = new Headers({
  "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS) Version/15.4 Safari/605.1",
});
const started = [{ event_name: "session_started" }];

describe("visit context", () => {
  it.each([
    "",
    "0.0.0.0",
    "127.0.0.1",
    "192.168.0.15",
    "172.16.0.5",
    "10.0.0.3",
    "100.64.0.1",
    "198.51.100.9",
    "224.1.2.3",
    "203.0.113.2",
    "169.254.23.2",
    "008.8.8.8",
    "example.com",
    "8.8.8.8/other",
    "8.8.8.8,1.1.1.1",
    "257.2.3.4",
    "fd00::1",
    "fe80::1",
    "::1",
    "::ffff:7f00:1",
    "2001:db8::1",
    "2002:7f00:1::",
    "2001:4860::1::2",
  ])("rejects %s", (ip) => expect(isPublicIp(ip)).toBe(false));

  it("looks up public addresses only on start and stores only the allowed fields", async () => {
    const lookup = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            ip: "8.8.8.8",
            org: "Carrier",
            city: "City",
            country_name: "Country",
            latitude: 42,
          }),
        ),
    );
    const context = await visitContext(headers, "8.8.8.8", {}, started, lookup);
    expect(context).toMatchObject({ country: "Country", browser: "Safari", os: "iOS" });
    for (const key of ["city", "network_org", "ip", "latitude"]) expect(context).not.toHaveProperty(key);
    expect(lookup).toHaveBeenCalledWith(
      "https://ipapi.co/8.8.8.8/json/",
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(await visitContext(headers, "8.8.8.8", {}, [{ event_name: "page_view" }], lookup)).toEqual({});
    await visitContext(headers, "127.0.0.1", {}, started, lookup);
    expect(lookup).toHaveBeenCalledTimes(1);
    const hints = {
      model: "Test device",
      platform: "Android",
      platformVersion: "14",
      brands: [
        { brand: "Chromium", version: "119" },
        { brand: "Google Chrome", version: "120.4" },
      ],
    };
    const input = { hints, experience_consent: true, viewport: "390x840", timezone: "Asia/Ho_Chi_Minh" };
    expect(await visitContext(headers, "2001:4860:4860::8888", input, started, lookup)).toMatchObject({
      browser: "Google Chrome 120",
      os: "Android 14",
      device_model: hints.model,
      city: "City",
      network_org: "Carrier",
      viewport: "390x840",
      timezone: "Asia/Ho_Chi_Minh",
    });
    const off = await visitContext(
      headers,
      "8.8.8.8",
      input,
      [{ event_name: "session_started", properties: { privacy_tier: "pseudonymous" } }],
      lookup,
    );
    expect(off).not.toHaveProperty("city");
    expect(off).not.toHaveProperty("network_org");
  });

  it("does not lose the session or leak addresses on provider failure", async () => {
    for (const lookup of [
      async () => {
        throw new Error("timeout");
      },
      async () => new Response("not json"),
      async () => new Response("{}", { status: 429 }),
      async () => new Response(JSON.stringify({ error: true, city: "Unexpected" })),
    ]) {
      const context = await visitContext(headers, "8.8.8.8", { experience_consent: true }, started, lookup);
      expect(context).not.toHaveProperty("country");
      expect(context).not.toHaveProperty("city");
      expect(context.browser).toBe("Safari");
    }
  });

  it("excludes Insights routes and personal properties", () => {
    expect(isInsightsPath("/admin/insights?tab=journey&visitor=abc")).toBe(true);
    expect(isInsightsPath("https://fairpay.local/ADMIN/Insights/")).toBe(true);
    expect(isInsightsPath("/admin/people/journey")).toBe(false);
    for (const name of [
      "name",
      "fullName",
      "user_display_name",
      "email",
      "userEmail",
      "avatarUrl",
      "amount",
      "debt_amount",
      "ip",
      "user_id",
    ]) {
      expect(isPrivateTrackingKey(name)).toBe(true);
    }
    expect(isPrivateTrackingKey("flow_name")).toBe(false);
  });
});

describe("admin insights", () => {
  it("aligns a partial last day, keeping empty days and percentage points", () => {
    const daily = {
      days: [
        { prior: false, day_index: 6, result: { sessions: 5 } },
        { prior: true, day_index: 0, result: { sessions: 12 } },
      ],
    } as Daily;
    const rows = dailySeries(7, "2026-03-09T18:17:00", daily);
    expect(rows).toHaveLength(7);
    expect(rows[0].date.getDate()).toBe(3);
    expect(rows[0].previous?.sessions).toBe(12);
    expect(rows[1].current).toBeUndefined();
    expect(rows[6].current?.sessions).toBe(5);
    expect(change("bounce", 30, 40)).toBe(-10);
    expect(change("visitors", 30, 40)).toBe(-25);
    expect(change("duration", 0, 0)).toBe(0);
    expect(change("visitors", 1, 0)).toBe("new");
    expect(change("duration", 30, null)).toBeNull();
    expect(change("bounce", null, 20)).toBeNull();
    expect(rate(2, 50)).toBe(4);
  });

  it("uses only mature cohorts and weights visitors, not rates", () => {
    const recent = { cohort: "2026-12-28", weeks: [10, 6], mature: false };
    expect(returning([recent])).toBeNull();
    expect(
      returning([
        recent,
        { cohort: "2026-12-14", weeks: [8, 4], mature: true },
        { cohort: "2026-12-07", weeks: [2, 2], mature: true },
      ]),
    ).toBe(60);
  });

  it("shows an account once, with all its browsers, and deletes only shown rows", () => {
    const row = { sources: [], devices: [], countries: [], strip: [], visits: 1, events: 2 };
    const profile = { user_id: "u1", full_name: "Ada", email: "ada@example.test" };
    const rows = groupVisitors([
      { ...row, visitor: "abc00000", profile, devices: ["mobile"], sources: ["direct"], strip: [{ id: "2", at: "2027-01-02", events: 1 }] },
      { ...row, visitor: "xyz00000", profile: null, devices: ["desktop"], sources: ["referral"] },
      { ...row, visitor: "def00000", profile, devices: ["desktop"], sources: ["site"], strip: [{ id: "1", at: "2027-01-01", events: 1 }] },
      { ...row, visitor: "ghi00000", profile: null },
    ] as unknown as Visitor[]);
    expect(rows.map((guest) => guest.ids)).toEqual([["abc00000", "def00000"], ["xyz00000"], ["ghi00000"]]);
    expect(rows[0]).toMatchObject({ visits: 2, events: 4, devices: ["mobile", "desktop"] });
    expect(rows[0].strip.map((dot) => dot.id)).toEqual(["1", "2"]);

    const none: Filters = { who: null, source: null, country: null, device: null, search: "" };
    const ids = (filters: Partial<Filters>) =>
      visibleVisitors(rows, { ...none, ...filters }).map((guest) => guest.visitor);
    expect(ids({ search: "@Example", who: "signed", device: "desktop", source: "site" })).toEqual(["abc00000"]);
    expect(ids({ search: "def0" })).toEqual(["abc00000"]);
    expect(ids({ who: "anonymous", search: "referr" })).toEqual(["xyz00000"]);
    const shown = visibleVisitors(rows, { ...none, who: "anonymous" });
    expect(selectedGuests(shown, new Set(["abc00000", "ghi00000"])).flatMap((guest) => guest.ids)).toEqual(["ghi00000"]);
  });

  it("tells a visit without the technical events", () => {
    const at = (second: number) => new Date(Date.UTC(2027, 0, 1, 0, 0, second)).toISOString();
    const event = (name: string, second: number, path: string, properties = {}) => ({
      id: `${name}${second}`, at: at(second), event: name, path, properties,
    });
    const steps = storySteps({
      started_at: at(0),
      events: [
        event("session_started", 0, "/login?next=a"),
        event("page_view", 0, "/login"),
        event("page_engaged", 8, "/login", { active_ms: 5000 }),
        event("auth_login", 10, "/login"),
        event("page_view", 14, "/"),
      ],
    } as unknown as Visit);
    expect(steps.map((step) => [step.event.event, step.offset, step.seconds])).toEqual([
      ["page_view", 0, 5],
      ["auth_login", 10, 4],
      ["page_view", 14, 0],
    ]);
  });

  it("treats five minutes as offline and uses local day boundaries", () => {
    const now = new Date(2026, 11, 31, 0, 2);
    const at = now.getTime();
    expect(liveNow(new Date(at - 299999).toISOString(), at)).toBe(true);
    expect(liveNow(new Date(at - 300000).toISOString(), at)).toBe(false);
    expect(isTodayOrYesterday(new Date(at - 300000), now)).toBe("yesterday");
  });
});
