import { describe, expect, it, vi } from "vitest";
import { buildSlackBuilderUrl, buildSlackMessage, reminderMonth } from "../slack-reminder";

vi.mock("@/utility/supabaseClient", () => ({ supabaseClient: { rpc: vi.fn() } }));

const token = "0123456789abcdef0123456789abcdef";
const say = ((key: string, values?: object) => [key, ...Object.values(values ?? {})].join(" ")) as Parameters<typeof buildSlackMessage>[2];

describe("buildSlackMessage", () => {
  it("points Slack at a public picture and a button to Home", () => {
    const { blocks } = buildSlackMessage(token, "vi", say);
    expect(blocks.map((block) => block.type)).toEqual(["section", "image", "actions"]);
    expect(blocks[0]).toMatchObject({ text: { type: "mrkdwn", text: expect.stringMatching(/^\*.*<!channel>\*\n.*tháng \d+$/) } });
    expect(blocks[1]).toMatchObject({ image_url: `https://long-pay.vercel.app/api/og/reminder?t=${token}` });
    const button = (blocks[2] as { elements: { url: string; style: string }[] }).elements[0];
    expect(button.style).toBe("primary");
    expect(button.url).toMatch(/^https:\/\/long-pay\.vercel\.app\/\?utm_source=slack&utm_medium=chat&/);
  });

  it("names the month in Vietnam, not in UTC", () => {
    const newYearInVietnam = new Date("2026-12-31T17:30:00Z");
    expect(reminderMonth("vi", newYearInVietnam)).toBe("tháng 1");
    expect(reminderMonth("en", newYearInVietnam)).toBe("January");
  });

  it("survives the trip through the builder address", () => {
    const message = buildSlackMessage(token, "en", say);
    const url = new URL(buildSlackBuilderUrl(message));
    expect(url.pathname).toBe("/block-kit-builder/");
    expect(JSON.parse(decodeURIComponent(url.hash.slice(1)))).toEqual(message);
    expect(url.hash).toContain("lang%3Den");
  });
});
