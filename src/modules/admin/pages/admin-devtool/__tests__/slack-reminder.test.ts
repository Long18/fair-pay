import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildSlackBuilderUrl, buildSlackMessage, parseWorkspaceId, readWorkspaces, rememberWorkspace } from "../slack-reminder";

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
    const url = new URL(buildSlackBuilderUrl("T09CFNUFL", message));
    expect(url.pathname).toBe("/block-kit-builder/T09CFNUFL");
    expect(JSON.parse(decodeURIComponent(url.hash.slice(1)))).toEqual(message);
    expect(url.hash).toContain("lang%3Den");
  });
});

describe("workspaces", () => {
  beforeEach(() => localStorage.clear());

  it("reads the id out of a Slack address", () => {
    expect(parseWorkspaceId("https://app.slack.com/client/T0AAAA111/C0BBBB222")).toBe("T0AAAA111");
    expect(parseWorkspaceId("https://app.slack.com/block-kit-builder/T09CFNUFL/templates")).toBe("T09CFNUFL");
    expect(parseWorkspaceId("T09CFNUFL")).toBe("T09CFNUFL");
    expect(parseWorkspaceId("https://acme.slack.com")).toBeNull();
    expect(parseWorkspaceId("javascript:alert(1)")).toBeNull();
  });

  it("puts the last used one first and ignores broken storage", () => {
    rememberWorkspace({ id: "T0AAAA111", name: "Bạn bè" });
    expect(readWorkspaces().map((item) => item.id)).toEqual(["T0AAAA111", "T09CFNUFL"]);
    rememberWorkspace({ id: "T09CFNUFL", name: "Amanotes" });
    expect(readWorkspaces().map((item) => item.id)).toEqual(["T09CFNUFL", "T0AAAA111"]);
    localStorage.setItem("fairpay:slack-workspaces", "{oops");
    expect(readWorkspaces()).toHaveLength(1);
  });
});
