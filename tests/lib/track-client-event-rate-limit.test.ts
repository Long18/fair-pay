import { afterEach, describe, expect, it, vi } from "vitest";
import { isSendingTooFast } from "../../supabase/functions/track-client-event/rate-limit";

const stored = (count: number) => vi.fn().mockResolvedValue({ count, error: null });

describe("isSendingTooFast", () => {
  afterEach(() => vi.restoreAllMocks());

  it("counts a signed-in person by account, whatever network they are on", async () => {
    const count = stored(599);
    expect(await isSendingTooFast({ userId: "u1", ipHash: "office" }, count)).toBe(false);
    expect(count).toHaveBeenCalledWith("user_id", "u1", expect.any(String));
    expect(await isSendingTooFast({ userId: "u1", ipHash: "office" }, stored(600))).toBe(true);
  });

  it("leaves room for a whole office of signed-out people", async () => {
    // 48 people, each at the busiest minute ever recorded for one person
    expect(await isSendingTooFast({ userId: null, ipHash: "office" }, stored(48 * 39))).toBe(false);
    expect(await isSendingTooFast({ userId: null, ipHash: "office" }, stored(3000))).toBe(true);
  });

  it("lets events in when it cannot count", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = vi.fn().mockResolvedValue({ count: null, error: { message: "down" } });
    expect(await isSendingTooFast({ userId: "u1", ipHash: null }, broken)).toBe(false);
    expect(await isSendingTooFast({ userId: null, ipHash: null }, stored(9999))).toBe(false);
  });
});
