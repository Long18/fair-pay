import { describe, expect, it, vi } from "vitest";
import { buildSlackBuilderUrl, buildSlackMessage } from "../slack-reminder";

vi.mock("@/utility/supabaseClient", () => ({ supabaseClient: { rpc: vi.fn() } }));

const token = "0123456789abcdef0123456789abcdef";
const say = ((key: string) => key) as Parameters<typeof buildSlackMessage>[2];

describe("buildSlackMessage", () => {
  it("points Slack at a public picture and a button to Home", () => {
    const { blocks } = buildSlackMessage(token, "vi", say);
    expect(blocks.map((block) => block.type)).toEqual(["header", "section", "image", "actions", "context"]);
    expect(blocks[2]).toMatchObject({ image_url: `https://long-pay.vercel.app/api/og/reminder?t=${token}` });
    const button = (blocks[3] as { elements: { url: string; style: string }[] }).elements[0];
    expect(button.style).toBe("primary");
    expect(button.url).toMatch(/^https:\/\/long-pay\.vercel\.app\/\?utm_source=slack&utm_medium=chat&/);
  });

  it("survives the trip through the builder address", () => {
    const message = buildSlackMessage(token, "en", say);
    const url = new URL(buildSlackBuilderUrl(message));
    expect(url.pathname).toBe("/block-kit-builder/");
    expect(JSON.parse(decodeURIComponent(url.hash.slice(1)))).toEqual(message);
    expect(url.hash).toContain("lang%3Den");
  });
});
