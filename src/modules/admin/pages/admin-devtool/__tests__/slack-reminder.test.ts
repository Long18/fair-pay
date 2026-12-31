import { describe, expect, it, vi } from "vitest";
import { buildSlackBuilderUrl, buildSlackMessage, readSlackText, rememberSlackText, reminderMonth, toSlackText } from "../slack-reminder";

vi.mock("@/utility/supabaseClient", () => ({ supabaseClient: { rpc: vi.fn() } }));

const token = "0123456789abcdef0123456789abcdef";
const say = ((key: string) => key) as Parameters<typeof buildSlackMessage>[2];

describe("buildSlackMessage", () => {
  it("points Slack at a public picture and a button to Home", () => {
    const { blocks } = buildSlackMessage(token, "vi", say);
    expect(blocks.map((block) => block.type)).toEqual(["section", "image", "actions"]);
    expect(blocks[0]).toMatchObject({ text: { type: "mrkdwn", text: "*devtool.slack.messageText*" } });
    expect(buildSlackMessage(token, "vi", say, "Chào").blocks[0]).toMatchObject({ text: { text: "*Chào*" } });
    expect(blocks[1]).toMatchObject({ image_url: `https://long-pay.vercel.app/api/og/reminder?t=${token}` });
    const button = (blocks[2] as { elements: { url: string; style: string }[] }).elements[0];
    expect(button.style).toBe("primary");
    expect(button.url).toMatch(/^https:\/\/long-pay\.vercel\.app\/\?utm_source=slack&utm_medium=chat&/);
  });

  it("turns typed words into Slack markup", () => {
    expect(toSlackText("Team ơi @channel... :pepe:\nTổng kết {month} <!here> a&b", "vi")).toMatch(
      /^\*Team ơi <!channel>\.\.\. :pepe:\*\nTổng kết tháng \d+ &lt;!here&gt; a&amp;b$/,
    );
    expect(toSlackText("*Đậm* thôi", "vi")).toBe("*Đậm* thôi");
  });

  it("remembers the wording until it is cleared", () => {
    rememberSlackText("Trả tiền nào");
    expect(readSlackText()).toBe("Trả tiền nào");
    rememberSlackText(" ");
    expect(readSlackText()).toBe("");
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
