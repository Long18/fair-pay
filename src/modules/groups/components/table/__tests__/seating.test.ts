import { describe, expect, it } from "vitest";
import { coinMove, coinNets, groupLooks, MAX_SEATS, planCoins, seatGuests } from "../seating";

const person = (id: string, balance = 0, name = id) => ({ user_id: id, user_name: name, balance });
const people = [person("ha", 335_000), person("binh", -240_000), person("lan", -160_000), person("dung", 185_000), person("an", -120_000)];
const debts = [
  { from: "binh", to: "ha", amount: 240_000 },
  { from: "lan", to: "ha", amount: 95_000 },
  { from: "lan", to: "dung", amount: 65_000 },
  { from: "an", to: "dung", amount: 120_000 },
];

describe("group table seating", () => {
  it("puts the viewer first and the people they owe next", () => {
    const seats = seatGuests(people, debts, "lan").map((g) => g.user_id);
    expect(seats.slice(0, 3)).toEqual(["lan", "ha", "dung"]);
    expect(seats).toHaveLength(5);
  });

  it("keeps everyone the viewer has a debt with when the group is too big", () => {
    const crowd = [...people, ...Array.from({ length: 12 }, (_, i) => person(`big${i}`, 9e6))];
    const seats = seatGuests(crowd, debts, "lan").map((g) => g.user_id);
    expect(seats).toHaveLength(MAX_SEATS);
    expect(seats).toEqual(expect.arrayContaining(["lan", "ha", "dung"]));
  });

  it("uses the full name when two people share a first name", () => {
    const guests = seatGuests([person("a", 0, "Nam Trần"), person("b", 0, "Nam Lê"), person("c", 0, "Hà Vũ")], [], "a");
    expect(guests.map((g) => g.short)).toEqual(["Nam Trần", "Nam Lê", "Hà"]);
  });

  it("has a place for every group size", () => {
    for (let n = 2; n <= MAX_SEATS; n++) expect(groupLooks(n)).toHaveLength(n);
  });
});

describe("group table coins", () => {
  it("adds up to zero and always leaves a coin with everyone, at any scale", () => {
    for (const scale of [0.0001, 0.01, 1, 37, 1000]) {
      const scaled = debts.map((d) => ({ ...d, amount: d.amount * scale }));
      const guests = seatGuests(people, scaled, "ha");
      const { unit, even } = planCoins(scaled, guests);
      const nets = coinNets(scaled, guests, unit);
      expect(nets.reduce((a, b) => a + b, 0)).toBe(0);
      expect(Math.min(...nets) + even).toBeGreaterThanOrEqual(1);
      expect(Math.max(...nets)).toBeLessThanOrEqual(12);
    }
  });

  it("turns a payment and its undo into the same coins, back and forth", () => {
    const guests = seatGuests(people, debts, "binh");
    const { unit } = planCoins(debts, guests);
    const before = coinNets(debts, guests, unit);
    const after = coinNets(debts.slice(1), guests, unit);
    const move = coinMove(before, after)!;
    expect(guests[move.from].user_id).toBe("binh");
    expect(guests[move.to].user_id).toBe("ha");
    expect(coinMove(after, before)).toEqual({ from: move.to, to: move.from, amount: move.amount });
  });

  it("does not guess when several debts changed at once", () => {
    const guests = seatGuests(people, debts, "binh");
    const { unit } = planCoins(debts, guests);
    expect(coinMove(coinNets(debts, guests, unit), coinNets([], guests, unit))).toBeNull();
    expect(coinMove([1, -1], [1, -1])).toBeNull();
  });
});
