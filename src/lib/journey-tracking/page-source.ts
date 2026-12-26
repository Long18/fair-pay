export type PageArea =
  | "home"
  | "person"
  | "expense"
  | "group"
  | "people"
  | "payment"
  | "insights"
  | "personal_ledger"
  | "admin"
  | "auth"
  | "other";

/** `direct` means a link from outside, a bookmark or a reload. */
export type PageSource = PageArea | "notification" | "direct";

const AREAS: Array<[RegExp, PageArea]> = [
  [/^\/(dashboard)?$/, "home"],
  [/^\/debts\//, "person"],
  [/^\/expenses\//, "expense"],
  [/^\/groups\//, "group"],
  [/^\/(connections|friends|profile)/, "people"],
  [/^\/payments\//, "payment"],
  [/^\/balances/, "insights"],
  [/^\/my-money/, "personal_ledger"],
  [/^\/admin/, "admin"],
  [/^\/(login|register|forgot-password|update-password)/, "auth"],
];

/** A click on a notification explains the next page only if that page follows right away. */
const NOTIFICATION_WINDOW_MS = 3000;

let currentPath: string | null = null;
let source: PageSource = "direct";
let notificationClickedAt = Number.NEGATIVE_INFINITY;

export function getPageArea(path: string): PageArea {
  const pathname = path.split(/[?#]/)[0] ?? "";
  return AREAS.find(([pattern]) => pattern.test(pathname))?.[1] ?? "other";
}

export function markNotificationClicked(): void {
  notificationClickedAt = performance.now();
}

/** Where the person came from to reach the page they are on now. */
export function getPageSource(): PageSource {
  const path = window.location.pathname;
  if (path === currentPath) return source;

  if (performance.now() - notificationClickedAt < NOTIFICATION_WINDOW_MS) source = "notification";
  else source = currentPath === null ? "direct" : getPageArea(currentPath);

  notificationClickedAt = Number.NEGATIVE_INFINITY;
  currentPath = path;
  return source;
}
