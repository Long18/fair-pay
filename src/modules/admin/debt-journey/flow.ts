/** Turns tracking events into the screens a person went through. */
import type { DebtFilterTab } from "@/components/debts/debt-filter-tabs";
import { toBalances, type Debt, type Ledger } from "./ledger";

export const STAGES = ["away", "open", "balance", "person", "expense", "paid"] as const;
export type StageId = (typeof STAGES)[number];
export const stageRank = (stage: StageId) => STAGES.indexOf(stage);

export interface JourneyPerson {
  id: string;
  name: string | null;
  avatar_url: string | null;
  /** Has an open debt, moved money, or came by. */
  listed: boolean;
  reminded_at: string | null;
}

export interface JourneyVisit {
  id: string;
  user_id: string;
  started_at: string;
  device_type: string | null;
}

export interface JourneyEvent {
  id: string;
  visit_id: string;
  name: string;
  path: string;
  at: string;
  props: {
    counterparty_id?: string;
    expense_id?: string;
    is_expanded?: boolean;
    filter?: string;
    resource?: string;
    active_ms?: number;
    owe_count?: number;
    owed_count?: number;
    open_count?: number;
    settled_count?: number;
    split_count?: number;
  };
}

/** One thing a person can be looking at: the content of the page, without header or menu. */
export type Scene =
  | { view: "home"; open?: string; paid?: undefined; failed?: true }
  | { view: "debt"; with: string; tab?: "all" | "settled"; paid?: true; failed?: true }
  | { view: "expense"; id: string; paid?: true; failed?: true };

export const sceneKey = (scene: Scene) => JSON.stringify(Object.entries(scene).filter(([, value]) => value).sort());
export const isSameScene = (a: Scene, b: Scene) => sceneKey(a) === sceneKey(b);

/** How far along the flow a screen lies. */
export function sceneDepth(scene: Scene): number {
  if (scene.paid) return 4;
  if (scene.view === "home") return scene.open ? 1 : 0;
  return scene.view === "debt" ? 2 : 3;
}

export function sceneStage(scene: Scene): StageId {
  if (scene.paid) return "paid";
  if (scene.view === "home") return scene.failed ? "open" : "balance";
  return scene.view === "debt" ? "person" : "expense";
}

export type StepLabel = { key: string; count?: number; person?: string; expenseId?: string };

export interface JourneyStep {
  id: string;
  /** When the screen was seen. For a payment: right after it was stored. */
  at: number;
  /** Seconds into the visit. Null when the person never got here. */
  offset: number | null;
  label: StepLabel;
  scene: Scene;
  seconds: number | null;
  /** False: the person could have gone here next, but did not. */
  seen: boolean;
  /** What the person's own screen counted, to check the rebuilt numbers against. */
  counted: Pick<JourneyEvent["props"], "owe_count" | "owed_count" | "open_count" | "settled_count"> | null;
  /** Payments made in this visit, by the time they were stored. */
  payments: number[];
}

export interface StageStat {
  hits: number;
  seconds: number;
}

export interface Track {
  person: JourneyPerson;
  visits: JourneyVisit[];
  stage: StageId;
  stats: Partial<Record<StageId, StageStat>>;
  failed: boolean;
  lastSeen: string | null;
}

/** A phone's clock is rarely further off than this. */
export const CLOCK_SLACK_MS = 2 * 60_000;

const EVENT_STAGE: Record<string, StageId> = {
  session_started: "open",
  balance_viewed: "balance",
  debt_detail_viewed: "person",
  expense_detail_opened: "expense",
  debt_paid_reported: "paid",
};

const idAfter = (path: string, prefix: string) =>
  path.startsWith(prefix) ? path.slice(prefix.length).split(/[/?]/)[0] || undefined : undefined;
const debtWith = (event: JourneyEvent) => event.props.counterparty_id ?? idAfter(event.path, "/debts/");
const expenseOf = (event: JourneyEvent) => event.props.expense_id ?? idAfter(event.path, "/expenses/show/");

function pageView(path: string): Scene["view"] | null {
  if (path === "/" || path === "/dashboard") return "home";
  if (path.startsWith("/debts/")) return "debt";
  return path.startsWith("/expenses/show/") ? "expense" : null;
}

const VIEW_STAGE = { home: "balance", debt: "person", expense: "expense" } as const;

export function trackPerson(person: JourneyPerson, visits: JourneyVisit[], events: Map<string, JourneyEvent[]>): Track {
  const stats: Track["stats"] = {};
  let failed = false;
  for (const visit of visits) {
    // A visit counts even when its first event was lost
    const open = (stats.open ??= { hits: 0, seconds: 0 });
    open.hits += 1;
    for (const event of events.get(visit.id) ?? []) {
      if (event.name === "data_load_failed") failed = true;
      if (event.name === "page_engaged") {
        const view = pageView(event.path);
        const stat = view && stats[VIEW_STAGE[view]];
        if (stat) stat.seconds += Number(event.props.active_ms ?? 0) / 1000;
        continue;
      }
      const stage = EVENT_STAGE[event.name];
      if (stage && stage !== "open") (stats[stage] ??= { hits: 0, seconds: 0 }).hits += 1;
    }
  }
  const lastSeen = visits.map((visit) => visit.started_at).sort().at(-1) ?? null;
  const stage = [...STAGES].reverse().find((id) => stats[id]) ?? "away";
  return { person, visits, stage, stats, failed, lastSeen };
}

function readEvent(event: JourneyEvent): Pick<JourneyStep, "label" | "scene" | "counted"> | null {
  const { props } = event;
  const other = debtWith(event);
  const expenseId = expenseOf(event);
  switch (event.name) {
    case "balance_viewed": {
      const count = (props.owe_count ?? 0) + (props.owed_count ?? 0);
      return { label: { key: count ? "sawBalance" : "sawNoDebt" }, scene: { view: "home" }, counted: props };
    }
    case "dashboard_balance_card_clicked":
      if (!props.is_expanded || !other) return null;
      return { label: { key: "openedRow", person: other }, scene: { view: "home", open: other }, counted: null };
    case "debt_detail_viewed":
      if (!other) return null;
      return { label: { key: "sawDebt", person: other, count: props.open_count ?? 0 }, scene: { view: "debt", with: other }, counted: props };
    case "debt_filter_changed": {
      if (!other) return null;
      const tab = props.filter as DebtFilterTab;
      const key = tab === "all" ? "filteredAll" : tab === "settled" ? "filteredSettled" : "filteredOpen";
      return { label: { key }, scene: { view: "debt", with: other, ...(tab === "all" || tab === "settled" ? { tab } : {}) }, counted: null };
    }
    case "expense_detail_opened":
      return expenseId ? { label: { key: "openedExpense", expenseId }, scene: { view: "expense", id: expenseId }, counted: null } : null;
    case "debt_paid_reported": {
      const label = { key: "paid", count: props.split_count ?? 1 };
      if (pageView(event.path) === "expense" && expenseId) return { label, scene: { view: "expense", id: expenseId, paid: true }, counted: null };
      return other ? { label, scene: { view: "debt", with: other, paid: true }, counted: null } : null;
    }
    case "debt_paid_undone": {
      const label = { key: "undid" };
      if (pageView(event.path) === "expense" && expenseId) return { label, scene: { view: "expense", id: expenseId }, counted: null };
      return other ? { label, scene: { view: "debt", with: other }, counted: null } : null;
    }
    case "data_load_failed":
      if (props.resource === "balances") return { label: { key: "failedHome" }, scene: { view: "home", failed: true }, counted: null };
      if (props.resource === "debt_detail" && other) return { label: { key: "failedDebt" }, scene: { view: "debt", with: other, failed: true }, counted: null };
      if (props.resource === "expense" && expenseId) return { label: { key: "failedExpense" }, scene: { view: "expense", id: expenseId, failed: true }, counted: null };
      return null;
    default:
      return null;
  }
}

/** What the person could have opened after their last screen. */
function nextSteps(personId: string, last: JourneyStep | undefined, ledger: Ledger): JourneyStep[] {
  const at = last?.at ?? Date.now();
  const debts = ledger.debtsAt(personId, at);
  const open = debts.filter((debt) => debt.remaining > 0);
  const biggest = toBalances(debts)[0]?.counterparty;
  const current = last?.scene.view === "debt" ? last.scene.with
    : last?.scene.view === "home" ? last.scene.open
    : last?.scene.view === "expense" ? open.find((debt) => debt.expenseId === (last.scene as { id: string }).id)?.counterparty
    : undefined;
  const other = open.some((debt) => debt.counterparty === current) ? current! : biggest;
  if (!other) return [];
  const withOther = open.filter((debt) => debt.counterparty === other);
  const steps: Pick<JourneyStep, "label" | "scene">[] = [
    { label: { key: "sawBalance" }, scene: { view: "home" } },
    { label: { key: "openedRow", person: other }, scene: { view: "home", open: other } },
    { label: { key: "nextDebt", person: other }, scene: { view: "debt", with: other } },
  ];
  if (withOther[0]) steps.push({ label: { key: "openedExpense", expenseId: withOther[0].expenseId }, scene: { view: "expense", id: withOther[0].expenseId } });
  if (withOther.some((debt) => debt.direction === "i_owe")) steps.push({ label: { key: "nextPaid" }, scene: { view: "debt", with: other, paid: true } });
  const reached = !last || (last.scene.view === "home" && last.scene.failed) ? -1 : sceneDepth(last.scene);
  return steps
    .filter((step) => sceneDepth(step.scene) > reached)
    .map((step) => ({ ...step, id: `next-${sceneKey(step.scene)}`, at, offset: null, seconds: null, seen: false, counted: null, payments: [] }));
}

export function visitSteps(personId: string, events: JourneyEvent[], ledger: Ledger): JourneyStep[] {
  const steps: JourneyStep[] = [];
  const payments: number[] = [];
  const startedAt = events[0] ? Date.parse(events[0].at) : 0;
  for (const event of events) {
    if (event.name === "page_engaged") {
      const view = pageView(event.path);
      const last = steps.findLast((step) => step.scene.view === view);
      if (last) last.seconds = (last.seconds ?? 0) + Number(event.props.active_ms ?? 0) / 1000;
      continue;
    }
    const read = readEvent(event);
    if (!read) continue;
    const at = Date.parse(event.at);
    let shownAt = at;
    if (event.name === "debt_paid_reported" || event.name === "debt_paid_undone") {
      const storedAt = ledger.paymentNear(personId, at, CLOCK_SLACK_MS, payments);
      if (storedAt !== null) {
        shownAt = storedAt;
        payments.push(storedAt);
        // What came before the payment was seen before it, whatever the phone's clock says
        for (const step of steps) step.at = Math.min(step.at, storedAt - 1);
      }
    }
    steps.push({
      ...read,
      id: event.id,
      at: Math.max(shownAt, payments.at(-1) ?? 0),
      payments,
      offset: Math.max(0, Math.round((at - startedAt) / 1000)),
      seconds: null,
      seen: true,
    });
  }
  return [...steps, ...nextSteps(personId, steps.at(-1), ledger)];
}

/** The debts behind a screen. A payment the person never made is only imagined here. */
export function sceneDebts(personId: string, step: Pick<JourneyStep, "at">, scene: Scene, seen: boolean, ledger: Ledger): Debt[] {
  const debts = ledger.debtsAt(personId, step.at);
  if (!scene.paid || seen) return debts;
  return debts.map((debt) => {
    const isPaidNow = debt.direction === "i_owe" && debt.remaining > 0
      && (scene.view === "debt" ? debt.counterparty === scene.with : scene.view === "expense" && debt.expenseId === scene.id);
    if (!isPaidNow) return debt;
    const share = debt.paid + debt.remaining;
    return { ...debt, share, paid: share, remaining: 0, status: "paid" as const, paidAt: new Date(step.at).toISOString() };
  });
}

/** True when the numbers on a visited screen may differ from what the person really saw. */
export function isEstimate(personId: string, step: JourneyStep, debts: Debt[], ledger: Ledger): boolean {
  if (!step.seen || step.scene.failed) return false;
  const { scene, counted } = step;
  if (scene.view === "home" && counted) {
    const balances = toBalances(debts);
    const owe = balances.filter((balance) => balance.net < 0).length;
    if (owe !== counted.owe_count || balances.length - owe !== counted.owed_count) return true;
  }
  if (scene.view === "debt" && counted) {
    const shown = debts.filter((debt) => debt.counterparty === scene.with);
    const open = shown.filter((debt) => debt.remaining > 0).length;
    if (open !== counted.open_count || shown.length - open !== counted.settled_count) return true;
  }
  if (scene.paid && !step.payments.includes(step.at)) return true;
  return ledger.isUncertain(step.at, CLOCK_SLACK_MS, scene.view === "expense" ? { expenseId: scene.id } : { person: personId }, step.payments);
}
