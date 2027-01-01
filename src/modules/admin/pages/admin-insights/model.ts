export const RANGES = [7, 30, 90] as const;
export type Days = (typeof RANGES)[number];
export type Dimension = "source" | "medium" | "campaign";
export type Metric = "sessions" | "visitors" | "duration" | "bounce";
/** Length and bounce are null when no visit in the range recorded every step. */
export type Metrics = Record<"sessions" | "visitors" | "events" | "signed_in", number> &
  Record<"duration" | "bounce", number | null>;
export type Rank = { total: number; rows: { label: string; count: number }[] };
export interface Traffic extends Record<Dimension | "device" | "language" | "pages", Rank> {
  current: Metrics;
  previous: Metrics;
  options: Record<Dimension, string[]>;
}
export interface Daily {
  days: { prior: boolean; day_index: number; result: Metrics }[];
  country: Rank;
  city: Rank;
}
export interface Profile {
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  ignored: boolean;
}
export interface Identity {
  visitor: string;
  profile: Profile | null;
}
export interface Visitor extends Identity {
  visits: number;
  events: number;
  last_seen: string;
  /** Null for a visitor whose visits hold no events, such as the ones from before journeys were recorded. */
  last_event: string | null;
  last_page: string | null;
  source: string;
  device: string | null;
  country: string | null;
  sources: string[];
  devices: string[];
  countries: string[];
  strip: { id: string; at: string; events: number }[];
}
/** One row of the list: an account with every browser it used, or one anonymous browser. */
export interface Guest extends Visitor {
  ids: string[];
}
export interface VisitEvent {
  id: string;
  at: string;
  event: string;
  path: string;
  target: string | null;
  category: string;
  flow: string | null;
  step: string | null;
  properties: Record<string, unknown>;
}
export interface Visit {
  id: string;
  started_at: string;
  last_seen: string;
  source: string;
  events: VisitEvent[];
  landing_path: string;
  landing_referrer: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  device_type: string | null;
  locale: string | null;
  country: string | null;
  city: string | null;
  network_org: string | null;
  browser: string | null;
  os: string | null;
  device_model: string | null;
  viewport: string | null;
  timezone: string | null;
}
export interface Detail extends Identity {
  sessions: Visit[];
}
export interface Cohort {
  cohort: string;
  weeks: number[];
  mature: boolean;
}
export interface Step {
  n: number;
  name: string;
  visitors: number;
}
export interface Filters {
  who: string | null;
  source: string | null;
  device: string | null;
  country: string | null;
  search: string;
}

/** A person who uses a phone and a laptop is one person. Rows arrive newest first. */
export function groupVisitors(rows: Visitor[]): Guest[] {
  const guests = new Map<string, Guest>();
  const merge = (a: string[], b: string[]) => Array.from(new Set([...a, ...b]));
  for (const row of rows) {
    const key = row.profile?.user_id ?? row.visitor;
    const guest = guests.get(key);
    if (!guest) {
      guests.set(key, { ...row, ids: [row.visitor] });
      continue;
    }
    guest.ids.push(row.visitor);
    guest.visits += row.visits;
    guest.events += row.events;
    guest.sources = merge(guest.sources, row.sources);
    guest.devices = merge(guest.devices, row.devices);
    guest.countries = merge(guest.countries, row.countries);
    guest.strip = [...guest.strip, ...row.strip].sort((a, b) => a.at.localeCompare(b.at));
  }
  return [...guests.values()];
}

export function visibleVisitors(rows: Guest[], filters: Filters) {
  const q = filters.search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (!filters.who || (filters.who === "signed") === !!row.profile) &&
      (!filters.source || row.sources.includes(filters.source)) &&
      (!filters.device || row.devices.includes(filters.device)) &&
      (!filters.country || row.countries.includes(filters.country)) &&
      (!q ||
        [row.profile?.full_name, row.profile?.email, ...row.ids, ...row.sources].some((value) =>
          value?.toLowerCase().includes(q),
        )),
  );
}

/** Only rows on screen can be deleted, so a ticked row that a filter hides stays. */
export function selectedGuests(shown: Guest[], checked: Set<string>) {
  return shown.filter((row) => checked.has(row.visitor));
}

export function dailySeries(days: Days, end: string, daily: Daily) {
  const current = new Map<number, Metrics>();
  const previous = new Map<number, Metrics>();
  for (const day of daily.days) (day.prior ? previous : current).set(day.day_index, day.result);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(end);
    date.setDate(date.getDate() - days + i + 1);
    return { date, current: current.get(i), previous: previous.get(i) };
  });
}

/** "new" when there was nothing before, null when the two periods cannot be compared. */
export function change(metric: Metric, current: number | null, previous: number | null) {
  if (current === null || previous === null) return null;
  if (metric === "bounce") return current - previous;
  if (previous === 0) return current ? "new" : 0;
  return (100 * (current - previous)) / previous;
}

export function rate(count: number, total: number) {
  return total ? (100 * count) / total : 0;
}

export function returning(rows: Cohort[]) {
  const mature = rows.filter((row) => row.mature);
  if (!mature.length) return null;
  return rate(
    mature.reduce((n, row) => n + row.weeks[1], 0),
    mature.reduce((n, row) => n + row.weeks[0], 0),
  );
}

export function liveNow(lastSeen: string, now: number) {
  const age = now - Date.parse(lastSeen);
  return age >= 0 && age < 300_000;
}

export function isTodayOrYesterday(date: Date, now: Date) {
  if (date.toDateString() === now.toDateString()) return "today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return date.toDateString() === yesterday.toDateString() ? "yesterday" : null;
}

export const placeOf = (visit: Visit) => [visit.city, visit.country].filter(Boolean).join(", ");

export const pagePath = (path: string) =>
  path.split("?")[0].replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, ":id");

export interface StoryStep {
  event: VisitEvent;
  /** Seconds since the visit began. */
  offset: number;
  /** Seconds the person stayed here. */
  seconds: number;
}

/**
 * A visit as the person lived it. The technical start of a visit is folded into the page it
 * opened, and "was active for N seconds" becomes the time spent on that page.
 */
export function storySteps(visit: Visit): StoryStep[] {
  const { events } = visit;
  const start = Date.parse(events[0]?.at ?? visit.started_at);
  const kept = events.filter((event, index) => {
    if (event.event === "page_engaged") return false;
    if (event.event !== "session_started") return true;
    return events[index + 1]?.event !== "page_view" || pagePath(events[index + 1].path) !== pagePath(event.path);
  });
  return kept.map((event, index) => {
    const at = Date.parse(event.at);
    const next = kept[index + 1];
    const active = events
      .filter((other) => other.event === "page_engaged" && other.path === event.path)
      .filter((other) => Date.parse(other.at) >= at && (!next || Date.parse(other.at) <= Date.parse(next.at)))
      .reduce((total, other) => total + Number(other.properties.active_ms ?? 0) / 1000, 0);
    return {
      event,
      offset: Math.round((at - start) / 1000),
      seconds: active || (next ? (Date.parse(next.at) - at) / 1000 : 0),
    };
  });
}
