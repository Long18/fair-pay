import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACTS } from "./acts";
import { nextAct } from "./deck";
import { route } from "./find-spot";
import { OUTINGS_PER_VISIT, countOuting, GAP_MS, keepQuiet, mayPerformOn, waitBeforeNext } from "./manners";

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe("the order of acts", () => {
  it("never repeats an act within 20 others, nor plays the same kind twice in a row", () => {
    const played = Array.from({ length: 300 }, () => nextAct(ACTS));
    played.forEach((act, i) => {
      expect(played.slice(Math.max(0, i - 20), i)).not.toContain(act);
      if (i) expect(act.kind).not.toBe(played[i - 1].kind);
    });
    expect(new Set(played).size).toBe(ACTS.length);
  });
});

describe("where the balloon goes", () => {
  it("leaves its own corner and never stops twice in the same place", () => {
    const places = [0, 400, 800, 1200].flatMap((x) => [100, 700].map((y) => ({ x, y })));
    for (let i = 0; i < 50; i++) {
      const stops = route(places, { x: 1240, y: 720 }, 3);
      expect(new Set(stops).size).toBe(3);
      expect(stops[0].x).toBeLessThan(800);
    }
  });
});

describe("when the balloon may perform", () => {
  it.each(["/", "/connections", "/reports", "/groups/show/1"])("plays on %s", (path) => expect(mayPerformOn(path)).toBe(true));
  it.each(["/admin", "/admin/users", "/debts/1", "/expenses/show/1", "/expenses/create", "/payments/1", "/login", "/groups/edit/1"])(
    "stays put on %s", (path) => expect(mayPerformOn(path)).toBe(false));

  it("waits between acts and stops after the last one of a visit", () => {
    expect(waitBeforeNext()).toBe(0);
    countOuting();
    expect(waitBeforeNext()).toBeGreaterThan(GAP_MS - 1000);
    for (let i = 1; i < OUTINGS_PER_VISIT; i++) countOuting();
    expect(waitBeforeNext()).toBe(Infinity);
  });

  it("keeps quiet for as long as it was asked to", () => {
    keepQuiet(5000);
    expect(waitBeforeNext()).toBe(Infinity);
    vi.useFakeTimers({ now: Date.now() + 6000 });
    expect(waitBeforeNext()).toBe(0);
    vi.useRealTimers();
  });
});
