import { beforeEach, describe, expect, it, vi } from "vitest";

describe("isFirstPaintNavigation", () => {
  let mod: typeof import("../first-paint");
  beforeEach(async () => {
    vi.resetModules();
    window.history.replaceState(null, "", "/connections");
    mod = await import("../first-paint");
  });

  it("stays false once the landing page has been left, also after coming back", () => {
    expect(mod.isFirstPaintNavigation()).toBe(true);
    window.history.pushState(null, "", "/");
    expect(mod.isFirstPaintNavigation()).toBe(false);
    window.history.pushState(null, "", "/connections");
    expect(mod.isFirstPaintNavigation()).toBe(false);
  });
});
