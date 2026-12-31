import { describe, expect, it, vi } from "vitest";
import { buildSlackBuilderUrl, buildSlackMessage } from "../slack-reminder";

vi.mock("@/utility/supabaseClient", () => ({ supabaseClient: { rpc: vi.fn() } }));

const token = "0123456789abcdef0123456789abcdef";
const say = ((key: string) => (key.endsWith("messageBody") ? "a & b <c>" : key)) as Parameters<typeof buildSlackMessage>[2];

describe("buildSlackMessage", () => {
  it("points Slack at a public picture and escapes the text", () => {
    const { blocks } = buildSlackMessage(token, "vi", say);
    expect(blocks[2]).toMatchObject({ type: "image", image_url: `https://long-pay.vercel.app/api/og/reminder?t=${token}` });
    const text = (blocks[1] as { text: { text: string } }).text.text;
    expect(text).toContain("a &amp; b &lt;c&gt;");
    expect(text).toMatch(/<https:\/\/long-pay\.vercel\.app\/dashboard\?utm_source=slack&amp;utm_medium=chat[^>|]*\|/);
  });

  it("survives the trip through the builder address", () => {
    const message = buildSlackMessage(token, "en", say);
    const url = new URL(buildSlackBuilderUrl(message));
    expect(url.pathname).toBe("/block-kit-builder/");
    expect(JSON.parse(decodeURIComponent(url.hash.slice(1)))).toEqual(message);
    expect(url.hash).toContain("lang%3Den");
  });
});
