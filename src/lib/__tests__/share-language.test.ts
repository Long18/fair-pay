import { describe, expect, it } from "vitest";

import { withShareLanguage, withShareVersion } from "../share-language";

describe("withShareLanguage", () => {
  it("marks share links made in English", () => {
    expect(withShareLanguage("https://long-pay.vercel.app/share/groups/1", "en-US")).toBe(
      "https://long-pay.vercel.app/share/groups/1?lang=en",
    );
    expect(withShareLanguage("/share/invite?code=A", "en")).toBe("/share/invite?code=A&lang=en");
  });

  it("leaves Vietnamese and other links alone", () => {
    expect(withShareLanguage("/share/groups/1", "vi")).toBe("/share/groups/1");
    expect(withShareLanguage("https://long-pay.vercel.app/groups/show/1", "en")).toBe(
      "https://long-pay.vercel.app/groups/show/1",
    );
  });
});

describe("withShareVersion", () => {
  it("gives a link shared later a new address", () => {
    const first = withShareVersion("/share/invite?code=A", 0);
    expect(first).toBe("/share/invite?code=A&v=0");
    expect(withShareVersion("/share/invite?code=A", 60_000)).not.toBe(first);
    expect(withShareVersion(first, 60_000)).toBe(first);
  });

  it("leaves other links alone", () => {
    expect(withShareVersion("https://long-pay.vercel.app/groups/show/1", 0)).toBe("https://long-pay.vercel.app/groups/show/1");
  });
});
