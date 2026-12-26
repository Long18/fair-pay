import { describe, expect, it } from "vitest";
import { COIN, dailyPuzzle, fewestMoves, solve } from "../puzzle";

const days = Array.from({ length: 400 }, (_, i) => 20_700 + i);

describe("daily table", () => {
  it("gives everyone the same table on the same day, whatever the meal", () => {
    expect(dailyPuzzle(20_813, 1)).toEqual(dailyPuzzle(20_813, 1));
    expect(dailyPuzzle(20_813, 3).nets).toEqual(dailyPuzzle(20_813, 0).nets);
  });

  it("always adds up, and the bills explain who is owed", () => {
    for (const day of days) {
      const { people, nets, bills } = dailyPuzzle(day, day % 4);
      expect(nets.reduce((a, b) => a + b)).toBe(0);
      for (const bill of bills) {
        expect(people).toContain(bill.payer);
        expect(bill.total % (bill.size * COIN)).toBe(0);
      }
    }
  });

  it("can be solved in exactly the promised number of moves", () => {
    for (const day of days) {
      const { nets, best } = dailyPuzzle(day, 0);
      const moves = solve(nets);
      const left = nets.slice();
      for (const { from, to, amount } of moves) {
        left[from] -= amount;
        left[to] += amount;
      }
      expect(moves).toHaveLength(best);
      expect(left.every((n) => n === 0)).toBe(true);
    }
  });

  it("finds pairs that cancel out", () => {
    expect(fewestMoves([5, 3, -5, -2, -1])).toBe(3);
    expect(fewestMoves([0, 0])).toBe(0);
  });
});
