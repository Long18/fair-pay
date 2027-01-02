import { describe, expect, it } from "vitest";
import { layoutBill, type BillPerson } from "./bill-layout";

const person = (id: string, share: number, paid: number, more: Partial<BillPerson> = {}): BillPerson => ({ id, name: `Lê Thu ${id}`, share, paid, ...more });
const payer = person("P", 49, 49, { payer: true });
const fills = (people: BillPerson[], width: number) => {
  const parts = layoutBill(people, width);
  expect(parts.reduce((sum, part) => sum + part.w, 0)).toBeCloseTo(width);
  parts.reduce((x, part) => { expect(part.x).toBeCloseTo(x); expect(part.w).toBeGreaterThan(0); return x + part.w; }, 0);
  return parts;
};

describe("layoutBill", () => {
  it("puts the payer first, then who has paid, then the holes", () => {
    const parts = fills([person("A", 55, 0), person("B", 69, 69), payer], 290);
    expect(parts.map((part) => [part.id, part.kind])).toEqual([["P", "sheet"], ["B", "sheet"], ["A:left", "hole"]]);
  });
  it("sews the newest payment next to what is missing", () => {
    const parts = fills([person("A", 55, 55, { paidAt: "2027-01-02T00:00:00Z" }), person("B", 69, 69, { paidAt: "2027-01-01T00:00:00Z" }), payer, person("C", 9, 0)], 290);
    expect(parts.map((part) => part.id)).toEqual(["P", "B", "A", "C:left"]);
  });
  it("never writes half a name", () => {
    const parts = fills([payer, person("Khánh", 55, 30), person("B", 69, 69)], 290);
    expect(parts.filter((part) => part.kind === "sheet").map((part) => part.name)).not.toContain("Lê Thu Khánh");
  });
  it("splits someone who has paid in part into a piece and a hole", () => {
    const parts = fills([payer, person("A", 55, 30)], 290);
    expect(parts.slice(1)).toMatchObject([{ id: "A", amount: 30 }, { id: "A:left", kind: "hole", amount: 25 }]);
  });
  it("is one whole sheet of pieces once everyone has paid", () => {
    expect(fills([payer, person("A", 55, 55), person("B", 69, 69)], 290).every((part) => part.kind === "sheet")).toBe(true);
  });
  it("joins the holes when their names would not fit", () => {
    const people = [payer, ...["A", "B", "C", "D"].map((id) => person(id, 55, 0))];
    expect(fills(people, 290).at(-1)).toMatchObject({ kind: "hole", people: 4, amount: 220 });
    expect(fills(people, 620).filter((part) => part.kind === "hole")).toHaveLength(4);
  });
  it("keeps room for the name on a tiny hole", () => {
    expect(fills([person("P", 20, 20, { payer: true }), person("A", 138, 0), person("B", 15, 0)], 290).at(-1)!.w).toBeGreaterThanOrEqual(100);
  });
  it("marks a reported payment as held, not as paid", () => {
    expect(fills([payer, person("A", 55, 0, { waiting: true })], 290).at(-1)!.kind).toBe("held");
  });
  it("still fits with thirty people, and shows nothing without a width or an amount", () => {
    fills([payer, ...Array.from({ length: 30 }, (_, i) => person(String(i), 10, i % 3 ? 10 : 0))], 290);
    expect(layoutBill([payer], 0)).toEqual([]);
    expect(layoutBill([person("A", 0, 0)], 290)).toEqual([]);
  });
});
