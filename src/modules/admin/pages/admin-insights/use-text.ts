import { useAdminTranslation } from "../../i18n";
import type { InsightKey } from "./copy";
import { isTodayOrYesterday, pagePath, type Identity, type VisitEvent } from "./model";

/** First match wins, so the exact pages sit above the ones that share their prefix. */
const PAGES: [RegExp, InsightKey][] = [
  [/^\/(dashboard)?$/, "pageHome"],
  [/^\/login/, "pageLogin"],
  [/^\/register/, "pageRegister"],
  [/^\/(forgot|update)-password/, "pagePassword"],
  [/^\/privacy/, "pagePrivacy"],
  [/^\/terms/, "pageTerms"],
  [/^\/about/, "pageAbout"],
  [/^\/contact/, "pageContact"],
  [/^\/balances/, "pageBalances"],
  [/\/expenses\/create$/, "pageExpenseNew"],
  [/^\/expenses\/./, "pageExpense"],
  [/^\/expenses/, "pageExpenses"],
  [/^\/groups\/./, "pageGroup"],
  [/^\/groups/, "pageGroups"],
  [/^\/friends\/./, "pageFriend"],
  [/^\/friends/, "pageFriends"],
  [/^\/connections/, "pageConnections"],
  [/^\/debts/, "pageDebt"],
  [/^\/payments\/./, "pagePayment"],
  [/^\/payments/, "pagePayments"],
  [/^\/profile/, "pageProfile"],
  [/^\/settings/, "pageSettings"],
  [/^\/recurring-expenses/, "pageRecurring"],
  [/^\/my-money/, "pageMoney"],
  [/^\/reports/, "pageReports"],
  [/^\/ai-chat/, "pageChat"],
  [/^\/admin/, "pageAdmin"],
];

const EVENTS: Partial<Record<string, InsightKey>> = {
  page_engaged: "stayed",
  page_leave: "left",
  page_exit: "left",
  page_hide: "left",
  tab_hidden: "switched",
  tab_switch: "switched",
  profile_opened: "profileOpened",
  settings_opened: "settingsOpened",
  group_detail_opened: "groupOpened",
  friend_detail_opened: "friendOpened",
  debt_detail_opened: "debtOpened",
  expense_detail_opened: "expenseOpened",
  dashboard_pond_impression: "pondSeen",
  dashboard_pond_session_end: "pondEnded",
  dashboard_tab_changed: "tabChanged",
  form_step_view: "formStep",
  auth_login_started: "loginStarted",
  auth_login_submitted: "loginSent",
  auth_login_failed: "loginFailed",
  auth_login: "loggedIn",
  auth_login_success: "loggedIn",
  expense_create_success: "createdExpense",
  debt_paid_reported: "paidDebt",
  settlement_completed: "settled",
  debt_settle_success: "settled",
};

const TABS: Partial<Record<string, InsightKey>> = {
  "nav:dashboard-tab:balances": "balancesTab",
  "nav:dashboard-tab:activity": "activityTab",
  "nav:dashboard-tab:history": "historyTab",
  "nav:dashboard-tab:groups": "groupsTab",
  "nav:dashboard-tab:friends": "friendsTab",
};

const SAME_WORDS = ["desktop", "mobile", "tablet", "direct"] as const;

export function useText() {
  const { tAdmin, locale } = useAdminTranslation();
  const t = (key: InsightKey, options?: Record<string, string | number>) => tAdmin(`insights.${key}`, options);
  const num = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 });
  const percent = (n: number) => `${num(n)}%`;
  const capital = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

  /** Same wording as the Debt journey page. */
  const duration = (seconds: number) => {
    const total = Math.max(0, Math.round(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    if (!m) return tAdmin("layout.debtJourney.seconds", { s });
    return tAdmin(`layout.debtJourney.${s ? "minutesSeconds" : "minutes"}`, { m, s });
  };
  const day = (date: Date) => date.toLocaleDateString(locale, { day: "numeric", month: "numeric" });
  const when = (at: string) => {
    const date = new Date(at);
    const near = isTodayOrYesterday(date, new Date());
    const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false });
    return `${near ? tAdmin(`common.${near}`) : day(date)}, ${time}`;
  };

  /** Written for the middle of a sentence. Use `capital` when it stands alone. */
  const pageName = (path: string) => {
    const clean = pagePath(path);
    const key = PAGES.find(([pattern]) => pattern.test(clean))?.[1];
    if (!key) return clean;
    return key === "pageAdmin" && clean.length > 6 ? `${t(key)} ${clean.slice(6)}` : t(key);
  };
  /** Devices and sources we know by name. Anything else is shown as it was sent. */
  const known = (value: string) => {
    const key = SAME_WORDS.find((word) => word === value);
    return key ? t(key) : value || t("none");
  };
  const guestName = ({ profile, visitor }: Identity) =>
    profile?.full_name || `${t(profile ? "signed" : "anonymous")} · ${visitor.slice(0, 8)}`;
  const language = (code: string) => {
    try {
      return capital(new Intl.DisplayNames(locale, { type: "language" }).of(code) ?? code);
    } catch {
      return code;
    }
  };

  const step = (event: Pick<VisitEvent, "event" | "path"> & Partial<VisitEvent>, first = false) => {
    const page = pageName(event.path);
    if (event.event === "session_started" || event.event === "page_view") {
      if (event.properties?.start_reason === "resumed") return t("resumed", { page });
      return t(first || event.event === "session_started" ? "entered" : "opened", { page });
    }
    if (event.event === "nav_click" || event.event === "cta_click") {
      const tab = TABS[event.target ?? ""];
      return tab ? t("selectTab", { target: t(tab) }) : t("clicked", { target: event.target || page });
    }
    const key = EVENTS[event.event];
    return key ? t(key, { page }) : t("action", { action: event.event.replaceAll("_", " ") });
  };

  return { t, tAdmin, locale, num, percent, capital, duration, day, when, pageName, known, guestName, language, step };
}
