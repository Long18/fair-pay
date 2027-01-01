import { describe, expect, it, vi } from "vitest";

vi.mock("@/utility/supabaseClient", () => ({ supabaseClient: {} }));

import { nameContains } from "@/modules/admin/pages/admin-people/utils";

const pattern = (term: string) => new RegExp(nameContains("name", term).value, "i");

describe("nameContains", () => {
  it("matches names with and without accents, both ways", () => {
    expect(pattern("bui duc").test("Bùi Đức Phúc")).toBe(true);
    expect(pattern("Bùi Đức").test("bui duc phuc")).toBe(true);
    expect(pattern("nguyen").test("Nguyễn Văn An")).toBe(true);
    expect(pattern("bui").test("Bảo")).toBe(false);
  });

  it("treats symbols as text, not as a pattern", () => {
    expect(pattern("a(b").test("xa(by")).toBe(true);
    expect(pattern("a.b").test("axb")).toBe(false);
    expect(pattern("c*[1]").test("C*[1]")).toBe(true);
  });
});
