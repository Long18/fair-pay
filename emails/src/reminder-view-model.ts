import debtReminderCopy from "./content/debt-reminder.static.json";
import type {
  BuildReminderViewModelInput,
  DebtReminderCopy,
  ReminderDebtBreakdownItem,
  ReminderDebtTransaction,
  ReminderGroupBreakdownItem,
  ReminderTotalMismatchWarning,
  ReminderViewModel,
  ReminderViewModelLine,
  ReminderWaitingClaim,
} from "./types";
import { DEFAULT_APP_URL, fillTemplate } from "./utils";

export const defaultDebtReminderCopy: DebtReminderCopy = debtReminderCopy;

export const REMINDER_VISIBLE_LINES = 5;
export const REMINDER_TIME_ZONE = "Asia/Ho_Chi_Minh";
const VISIBLE_ITEMS = 3;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NBSP = "\u00a0";
const DEFAULT_CURRENCY = "VND";

const fractionDigitsCache = new Map<string, number>();
const moneyFormatterCache = new Map<string, Intl.NumberFormat>();

function fractionDigits(currency: string): number {
  let digits = fractionDigitsCache.get(currency);
  if (digits === undefined) {
    digits = new Intl.NumberFormat("vi-VN", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 0;
    fractionDigitsCache.set(currency, digits);
  }
  return digits;
}

export function toMinorUnits(amount: number, currency: string): number {
  return Math.round(Math.abs(amount) * 10 ** fractionDigits(currency));
}

export function formatMoneyMinor(amountMinor: number, currency: string): string {
  let formatter = moneyFormatterCache.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat("vi-VN", { style: "currency", currency });
    moneyFormatterCache.set(currency, formatter);
  }
  return formatter.format(amountMinor / 10 ** fractionDigits(currency)).replace(/[\s\u202f]/g, NBSP);
}

const asOfFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: REMINDER_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour12: false,
});

export function formatAsOf(date: Date): { label: string; year: string } {
  const parts = asOfFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  const hour = part("hour") === "24" ? "00" : part("hour");
  return { label: `${hour}:${part("minute")} ${part("day")}/${part("month")}`, year: part("year") };
}

export function maskEmail(email?: string | null): string | null {
  const trimmed = email?.trim();
  if (!trimmed) return null;
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return null;
  return `${trimmed.charAt(0)}***${trimmed.slice(at)}`;
}

function counterpartyKeyOf(item: ReminderDebtBreakdownItem): string {
  return item.counterpartyKey || item.counterpartyEmail?.toLowerCase() || item.counterpartyName || "unknown";
}

interface RawLine {
  key: string;
  name: string;
  email: string | null;
  currency: string;
  amountMinor: number;
  waitingMinor: number;
  transactions: ReminderDebtTransaction[];
  /** Expenses the snapshot counts but does not name */
  unlisted: number;
}

/**
 * `debtBreakdown` is already netted per counterparty (same semantics as the balances on Home).
 * Old snapshots without it fall back to summing group rows per counterparty.
 */
function collectRawLines(debts: ReminderDebtBreakdownItem[], groups: ReminderGroupBreakdownItem[]): RawLine[] {
  const source = debts.length
    ? debts.map((item) => ({ item, currency: item.currency || DEFAULT_CURRENCY }))
    : groups.flatMap((group) =>
        group.counterparties.map((item) => ({ item, currency: item.currency || group.currency || DEFAULT_CURRENCY })),
      );

  const byKey = new Map<string, RawLine>();
  for (const { item, currency } of source) {
    const key = `${counterpartyKeyOf(item)}|${currency}`;
    const existing = byKey.get(key);
    const amountMinor = toMinorUnits(item.amount || 0, currency);
    const listed = item.transactions ?? [];
    const unlisted = Math.max(0, (item.transactionCount ?? 0) - listed.length);
    if (existing) {
      existing.amountMinor += amountMinor;
      existing.transactions.push(...listed);
      existing.unlisted += unlisted;
    } else {
      byKey.set(key, {
        key: counterpartyKeyOf(item),
        name: item.counterpartyName?.trim() || "",
        email: item.counterpartyEmail?.trim() || null,
        currency,
        amountMinor,
        waitingMinor: 0,
        transactions: [...listed],
        unlisted,
      });
    }
  }
  return Array.from(byKey.values()).filter((line) => line.amountMinor > 0);
}

function groupNamesByCounterparty(groups: ReminderGroupBreakdownItem[]): Map<string, string[]> {
  const ranked = new Map<string, Array<{ name: string; amount: number }>>();
  for (const group of groups) {
    if (!group.groupId || !group.groupName?.trim()) continue;
    for (const item of group.counterparties) {
      const key = counterpartyKeyOf(item);
      const list = ranked.get(key) ?? [];
      const existing = list.find((entry) => entry.name === group.groupName);
      if (existing) existing.amount += item.amount || 0;
      else list.push({ name: group.groupName.trim(), amount: item.amount || 0 });
      ranked.set(key, list);
    }
  }
  return new Map(
    Array.from(ranked, ([key, list]) => [
      key,
      list.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, "vi")).map((entry) => entry.name),
    ]),
  );
}

function buildGroupHint(names: string[], copy: DebtReminderCopy): string | null {
  if (!names.length) return null;
  const visible = names.slice(0, 2).join(", ");
  return names.length > 2 ? `${visible} ${fillTemplate(copy.groupHintMore, { n: String(names.length - 2) })}` : visible;
}

function buildNamesPreview(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]}, ${names[1]}`;
  return `${names[0]}, ${names[1]} và ${names.length - 2} người khác`;
}

/** Takes reported payments off what is still to pay, so nobody is asked to pay twice. */
function applyWaitingClaims(lines: RawLine[], claims: ReminderWaitingClaim[]): RawLine[] {
  return lines.map((line) => {
    const mine = claims.filter((claim) => claim.counterpartyKey === line.key && claim.currency === line.currency);
    if (!mine.length) return line;
    const claimed = new Map<string, number>();
    for (const item of mine.flatMap((claim) => claim.items)) claimed.set(item.expenseId, (claimed.get(item.expenseId) ?? 0) + item.amount);
    const listed = new Set(line.transactions.map((item) => item.expenseId));
    const claimedUnlisted = [...claimed.keys()].filter((id) => !listed.has(id)).length;
    const waitingMinor = mine.reduce((sum, claim) => sum + toMinorUnits(claim.amount, line.currency), 0);
    return {
      ...line,
      waitingMinor,
      amountMinor: Math.max(0, line.amountMinor - waitingMinor),
      transactions: line.transactions.filter((item) => !item.expenseId || (claimed.get(item.expenseId) ?? 0) < item.amount),
      unlisted: Math.max(0, line.unlisted - claimedUnlisted),
    };
  });
}

/** "An", "An và Bình", "5 người". */
function joinPeople(names: string[]): string {
  return names.length > 2 ? `${names.length} người` : names.join(" và ");
}

function whatFor(line: RawLine, copy: DebtReminderCopy): string | null {
  const names = line.transactions.map((item) => item.description.trim()).filter(Boolean);
  const hidden = names.length - VISIBLE_ITEMS + line.unlisted;
  const shown = names.slice(0, VISIBLE_ITEMS).join(", ");
  return shown && hidden > 0 ? `${shown} ${fillTemplate(copy.itemsMore, { n: String(hidden) })}` : shown || null;
}

/** First letters of the first and last word. The picture gets nothing else about anyone. */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).map((word) => [...word].find((char) => /[\p{L}\p{N}]/u.test(char))).filter(Boolean);
  return [words[0], words.length > 1 ? words[words.length - 1] : ""].join("").toLocaleUpperCase("vi");
}

function resolveAsOfDate(...candidates: Array<string | null | undefined | Date>): Date {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const date = candidate instanceof Date ? candidate : new Date(candidate);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return new Date();
}

export function buildReminderViewModel(input: BuildReminderViewModelInput): ReminderViewModel {
  const copy: DebtReminderCopy = { ...defaultDebtReminderCopy, ...input.content };
  const base = (input.appUrl || DEFAULT_APP_URL).replace(/\/$/, "");
  const hasAccount = input.recipient.hasAccount;
  const groups = input.context.groupBreakdown ?? [];

  const snapshotLines = collectRawLines(input.context.debtBreakdown ?? [], groups);
  const currencies = new Set(snapshotLines.map((line) => line.currency));
  const currency = snapshotLines[0]?.currency || input.context.primaryCurrency || DEFAULT_CURRENCY;
  const rawLines = applyWaitingClaims(snapshotLines, input.waitingClaims ?? []);

  const nameCounts = rawLines.reduce<Map<string, number>>((acc, line) => {
    if (line.name) acc.set(line.name, (acc.get(line.name) ?? 0) + 1);
    return acc;
  }, new Map());
  const groupNames = groupNamesByCounterparty(groups);
  const userName = input.recipient.name?.trim() || "";
  const nameOf = (line: RawLine) => line.name || maskEmail(line.email) || copy.unnamedCounterparty;
  const pageUrl = (path: string) => `${base}${path}?${new URLSearchParams({ src: "email_reminder" })}`;

  const unpaid = rawLines
    .filter((line) => line.amountMinor > 0)
    .sort((a, b) => b.amountMinor - a.amountMinor || nameOf(a).localeCompare(nameOf(b), "vi"));
  const names = unpaid.map(nameOf);
  const itemCount = unpaid.every((line) => line.transactions.length > 0)
    ? unpaid.reduce((sum, line) => sum + line.transactions.length + line.unlisted, 0)
    : 0;

  const totalAmountMinor = unpaid.reduce((sum, line) => sum + line.amountMinor, 0);
  const asOf = formatAsOf(resolveAsOfDate(input.context.computedAt, input.notificationCreatedAt, input.now));
  const overflowCount = Math.max(0, unpaid.length - REMINDER_VISIBLE_LINES);

  const tokens = {
    total: formatMoneyMinor(totalAmountMinor, currency),
    counterpartyCount: String(unpaid.length),
    people: joinPeople(names),
    items: itemCount ? `${itemCount} khoản chi` : "khoản chi",
    namesPreview: buildNamesPreview(names),
    asOf: asOf.label,
    userName,
    senderName: input.context.senderDisplayName?.trim() || "",
    groupName: input.context.primaryGroupName?.trim() || "",
    year: asOf.year,
    n: String(overflowCount),
  };

  const lines = unpaid.slice(0, REMINDER_VISIBLE_LINES).map((line): ReminderViewModelLine => {
    const name = nameOf(line);
    // Two people with one name are told apart by a masked email
    const masked = line.name && (nameCounts.get(line.name) ?? 0) > 1 ? maskEmail(line.email) : null;
    const what = [whatFor(line, copy) ?? buildGroupHint(groupNames.get(line.key) ?? [], copy), masked].filter(Boolean).join(" · ");
    const own = { ...tokens, name, items: line.transactions.length ? `${line.transactions.length + line.unlisted} khoản` : "các khoản" };
    return {
      key: line.key,
      name,
      amountMinor: line.amountMinor,
      amountLabel: formatMoneyMinor(line.amountMinor, line.currency),
      what: what || null,
      owedLabel: fillTemplate(copy.owedTo, own),
      href: pageUrl(hasAccount ? (UUID.test(line.key) ? `/debts/${line.key}` : "/") : "/register"),
      ctaLabel: fillTemplate(hasAccount ? copy.ctaPerson : copy.ctaGuest, own),
      pictureUrl: `${base}/api/og/pair?${new URLSearchParams({ a: initialsOf(userName), b: initialsOf(name) })}`,
      pictureAlt: fillTemplate(copy.pictureAlt, own),
    };
  });

  const warnings: ReminderTotalMismatchWarning[] = [];
  if (typeof input.context.totalAmount === "number" && input.context.totalAmount > 0) {
    const snapshotMinor = toMinorUnits(input.context.totalAmount, currency);
    const computedMinor = snapshotLines.reduce((sum, line) => sum + line.amountMinor, 0);
    if (snapshotMinor !== computedMinor && currencies.size <= 1) {
      warnings.push({ type: "total_mismatch", snapshotMinor, computedMinor });
    }
  }

  const waiting = rawLines.filter((line) => line.waitingMinor > 0);
  const reason =
    currencies.size > 1 ? "multi_currency" : totalAmountMinor > 0 ? undefined : waiting.length ? "waiting" : "zero_total";
  const intro = !hasAccount ? copy.introGuest : unpaid.length > 2 ? copy.introMany : unpaid.length > 1 ? copy.introTwo : copy.introOne;
  const blockCount = unpaid.length > 2 ? 1 : 2;

  return {
    status: reason ? "skip" : "ok",
    reason,
    currency,
    totalAmountMinor,
    totalLabel: tokens.total,
    counterpartyCount: unpaid.length,
    blocks: lines.slice(0, blockCount),
    rows: lines.slice(blockCount),
    rowCta: copy.ctaRow,
    overflow: overflowCount > 0 ? { label: fillTemplate(copy.overflow, tokens), href: pageUrl(hasAccount ? "/" : "/register") } : null,
    waitingNotes: waiting.map((line) =>
      fillTemplate(copy.waiting, { ...tokens, name: nameOf(line), amount: formatMoneyMinor(line.waitingMinor, line.currency) }),
    ),
    asOfLabel: asOf.label,
    subject: fillTemplate(hasAccount ? copy.subject : copy.subjectGuest, tokens),
    preheader: fillTemplate(copy.preheader, tokens),
    intro: `${userName ? fillTemplate(copy.greeting, tokens) : copy.greetingNoName} ${fillTemplate(intro, tokens)}`,
    footer: (hasAccount ? [copy.footerRegistered, copy.footerSettings] : [copy.footerGuest]).map((line) => fillTemplate(line, tokens)),
    logoUrl: `${base}/assets/email/logo.png`,
    variant: hasAccount ? "registered" : "guest",
    warnings,
  };
}

export function formatReminderPlainText(vm: ReminderViewModel): string {
  const people = [...vm.blocks, ...vm.rows].flatMap((line) => [
    `${line.name}: ${line.amountLabel}${line.what ? ` (${line.what})` : ""}`,
    `${line.ctaLabel}: ${line.href}`,
    "",
  ]);
  return [
    vm.intro,
    "",
    ...people,
    ...(vm.overflow ? [`${vm.overflow.label}: ${vm.overflow.href}`, ""] : []),
    ...vm.waitingNotes.flatMap((note) => [note, ""]),
    ...vm.footer,
  ].join("\n");
}
