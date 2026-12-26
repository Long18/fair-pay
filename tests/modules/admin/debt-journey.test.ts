import { describe, expect, it } from "vitest";
import { isEstimate, sceneDebts, visitSteps, trackPerson, type JourneyEvent } from "@/modules/admin/debt-journey/flow";
import { Ledger, toBalances, type LedgerExpense, type LedgerSplit, type LedgerVersion } from "@/modules/admin/debt-journey/ledger";

const DAY = "2027-01-05";
const at = (time: string) => `${DAY}T${time}.000Z`;
const ms = (time: string) => Date.parse(at(time));
const KNOWN_SINCE = "2026-02-01T00:00:00Z";

const dinner: LedgerExpense = { title: "Dinner", total: 300, currency: "VND", category: null, date: "2027-01-01", payer_id: "boss" };
const share: LedgerSplit = { expense_id: "e1", person: "ann", share: 100, paid: 0, paid_at: null };

function ledger(expenses: LedgerVersion<LedgerExpense>[], splits: LedgerVersion<LedgerSplit>[], knownSince = KNOWN_SINCE) {
  return new Ledger(expenses, splits, knownSince);
}

let eventCount = 0;
function event(time: string, name: string, path: string, props: JourneyEvent["props"] = {}): JourneyEvent {
  eventCount += 1;
  return { id: `event-${eventCount}`, visit_id: "v1", name, path, at: at(time), props };
}

describe("debts as they were", () => {
  it("shows the old amount and title before an edit, the new ones after", () => {
    const book = ledger(
      [["e1", at("10:00:00"), dinner], ["e1", null, { ...dinner, title: "Big dinner", total: 600 }]],
      [["s1", at("10:00:00"), share], ["s1", null, { ...share, share: 200 }]],
    );
    expect(book.debtsAt("ann", ms("09:00:00"))[0]).toMatchObject({ remaining: 100, expense: { title: "Dinner", total: 300 } });
    expect(book.debtsAt("ann", ms("11:00:00"))[0]).toMatchObject({ remaining: 200, expense: { title: "Big dinner", total: 600 } });
  });

  it("still knows an expense that was deleted later, and not one that did not exist yet", () => {
    const book = ledger(
      [["e1", at("08:00:00"), null], ["e1", at("10:00:00"), dinner]],
      [["s1", at("08:00:00"), null], ["s1", at("10:00:00"), share]],
    );
    expect(book.debtsAt("ann", ms("07:00:00"))).toEqual([]);
    expect(book.debtsAt("ann", ms("09:00:00"))).toHaveLength(1);
    expect(book.debtsAt("ann", ms("11:00:00"))).toEqual([]);
  });

  it("follows a part payment, the full payment and its undo", () => {
    const book = ledger([["e1", null, dinner]], [
      ["s1", at("08:00:00"), share],
      ["s1", at("09:00:00"), { ...share, paid: 40 }],
      ["s1", at("10:00:00"), { ...share, paid: 100, paid_at: at("09:00:00") }],
      ["s1", null, share],
    ]);
    const remaining = (time: string) => book.debtsAt("ann", ms(time))[0].remaining;
    expect([remaining("07:00:00"), remaining("08:30:00"), remaining("09:30:00"), remaining("10:30:00")]).toEqual([100, 60, 0, 100]);
    expect(toBalances(book.debtsAt("ann", ms("09:30:00")))).toEqual([]);
  });

  it("follows a changed payer to the other person", () => {
    const book = ledger([["e1", at("10:00:00"), dinner], ["e1", null, { ...dinner, payer_id: "cat" }]], [["s1", null, share]]);
    expect(toBalances(book.debtsAt("ann", ms("09:00:00")))).toMatchObject([{ counterparty: "boss", net: -100 }]);
    expect(toBalances(book.debtsAt("ann", ms("11:00:00")))).toMatchObject([{ counterparty: "cat", net: -100 }]);
    expect(toBalances(book.debtsAt("cat", ms("11:00:00")))).toMatchObject([{ counterparty: "ann", net: 100 }]);
  });
});

describe("a visit", () => {
  const paidLater = ledger([["e1", null, dinner]], [["s1", at("09:01:05"), share], ["s1", null, { ...share, paid: 100, paid_at: at("09:01:05") }]]);
  const payingVisit = [
    event("09:00:00", "session_started", "/"),
    event("09:00:01", "balance_viewed", "/", { owe_count: 1, owed_count: 0 }),
    event("09:00:10", "debt_detail_viewed", "/debts/boss", { counterparty_id: "boss", open_count: 1, settled_count: 0 }),
    // The phone runs behind: the payment was stored five seconds "later"
    event("09:01:00", "debt_paid_reported", "/debts/boss", { counterparty_id: "boss", split_count: 1 }),
    event("09:01:20", "page_engaged", "/debts/boss", { active_ms: 60_000 }),
  ];

  it("shows the debt before the payment and nothing left after it", () => {
    const steps = visitSteps("ann", payingVisit, paidLater);
    expect(steps.map((step) => [step.scene.view, step.seen])).toEqual([["home", true], ["debt", true], ["debt", true]]);
    const left = steps.map((step) => sceneDebts("ann", step, step.scene, step.seen, paidLater).reduce((sum, debt) => sum + debt.remaining, 0));
    expect(left).toEqual([100, 100, 0]);
    expect(steps.some((step) => isEstimate("ann", step, paidLater.debtsAt("ann", step.at), paidLater))).toBe(false);
    expect(steps[2].seconds).toBe(60);
  });

  it("offers the steps the person did not take, without calling them seen", () => {
    const book = ledger([["e1", null, dinner]], [["s1", null, share]]);
    const steps = visitSteps("ann", payingVisit.slice(0, 3), book);
    expect(steps.filter((step) => !step.seen).map((step) => step.scene)).toEqual([
      { view: "expense", id: "e1" },
      { view: "debt", with: "boss", paid: true },
    ]);
    const imagined = steps.at(-1)!;
    expect(sceneDebts("ann", imagined, imagined.scene, false, book)[0].remaining).toBe(0);
    expect(book.debtsAt("ann", imagined.at)[0].remaining).toBe(100);
  });

  it("places a person at the furthest step they reached", () => {
    const person = { id: "ann", name: "Ann", avatar_url: null, listed: true, reminded_at: null };
    const visit = { id: "v1", user_id: "ann", started_at: at("09:00:00"), device_type: "mobile" };
    expect(trackPerson(person, [visit], new Map([["v1", payingVisit]])).stage).toBe("paid");
    expect(trackPerson(person, [visit], new Map()).stage).toBe("open");
    expect(trackPerson(person, [], new Map()).stage).toBe("away");
  });
});

describe("the estimate label", () => {
  const home = (time: string, owe: number) => visitSteps("ann", [event(time, "balance_viewed", "/", { owe_count: owe, owed_count: 0 })], still)[0];
  const still = ledger([["e1", null, dinner]], [["s1", null, share]]);
  const check = (step: ReturnType<typeof home>, book: Ledger) => isEstimate("ann", step, book.debtsAt("ann", step.at), book);

  it("stays away when the rebuilt numbers match what the screen counted", () => {
    expect(check(home("09:00:00", 1), still)).toBe(false);
  });
  it("shows when the screen counted something else", () => {
    expect(check(home("09:00:00", 2), still)).toBe(true);
  });
  it("shows when a change came so close that its order is unknown", () => {
    const edited = ledger([["e1", null, dinner]], [["s1", at("09:00:30"), share], ["s1", null, { ...share, share: 120 }]]);
    expect(check(home("09:00:00", 1), edited)).toBe(true);
    expect(check(home("09:30:00", 1), edited)).toBe(false);
  });
  it("shows for visits older than the change log", () => {
    const young = ledger([["e1", null, dinner]], [["s1", null, share]], at("12:00:00"));
    expect(check(home("09:00:00", 1), young)).toBe(true);
  });
});
