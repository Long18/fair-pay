import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ALLOWED_TRACKING_EVENT_NAMES } from "@/lib/journey-tracking/allowed-events";

describe("tracking event names", () => {
  it("lists every name once, in the shape the database accepts", () => {
    expect(new Set(ALLOWED_TRACKING_EVENT_NAMES).size).toBe(ALLOWED_TRACKING_EVENT_NAMES.length);
    expect(ALLOWED_TRACKING_EVENT_NAMES.filter((name) => !/^[a-z][a-z0-9_]{1,63}$/.test(name))).toEqual([]);
  });

  it("stays readable for both the browser build and Deno", () => {
    const source = readFileSync(resolve("supabase/functions/_shared/allowed-tracking-events.ts"), "utf8");
    expect(source).not.toMatch(/^import /m);
  });
});
