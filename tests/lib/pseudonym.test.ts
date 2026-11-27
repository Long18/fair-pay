import { describe, expect, it } from "vitest";
import { pseudonymousSubjectKey } from "@/lib/analytics/pseudonym";

describe("pseudonymousSubjectKey", () => {
  it("returns a stable hashed token for the same user", async () => {
    const first = await pseudonymousSubjectKey("user-abc");
    const second = await pseudonymousSubjectKey("user-abc");
    expect(first).toBe(second);
    expect(first).not.toContain("user-abc");
    expect(first.length).toBeGreaterThanOrEqual(8);
  });
});