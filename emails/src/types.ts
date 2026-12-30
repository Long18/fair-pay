export interface RenderedEmail {
  subject: string;
  previewText: string;
  html: string;
  text: string;
}

export interface ReminderDebtTransaction {
  expenseId?: string | null;
  description: string;
  amount: number;
  currency?: string | null;
  expenseDate?: string | null;
}

export interface ReminderDebtBreakdownItem {
  counterpartyKey?: string | null;
  counterpartyName: string;
  counterpartyEmail?: string | null;
  amount: number;
  currency?: string | null;
  transactions?: ReminderDebtTransaction[];
  /** How many there are in all; `transactions` may hold only the first few. */
  transactionCount?: number;
}

export interface ReminderGroupBreakdownItem {
  groupId?: string | null;
  groupName: string;
  groupAvatarUrl?: string | null;
  subtotalAmount: number;
  currency?: string | null;
  counterparties: ReminderDebtBreakdownItem[];
}

/** Static, admin-editable copy. `*Html` fields are rich-text fragments authored in the React Email editor. */
export interface InviteEmailContent {
  subject: string;
  previewText: string;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  fallbackLinkLabel: string;
  footer: string;
  copyright: string;
  textSignature: string;
}

/** Vietnamese-only copy for the per-person debt reminder (`debt-reminder.static.json`). */
export interface DebtReminderCopy {
  subject: string;
  subjectGuest: string;
  preheader: string;
  greeting: string;
  greetingNoName: string;
  introOne: string;
  introTwo: string;
  introMany: string;
  introGuest: string;
  owedTo: string;
  pictureAlt: string;
  itemsMore: string;
  overflow: string;
  groupHintMore: string;
  unnamedCounterparty: string;
  ctaPerson: string;
  ctaRow: string;
  ctaGuest: string;
  waiting: string;
  footerRegistered: string;
  footerSettings: string;
  footerGuest: string;
  digestReminderBadge: string;
  digestReminderLink: string;
}

/** A payment the recipient already reported and the creditor has not answered yet. */
export interface ReminderWaitingClaim {
  counterpartyKey: string;
  amount: number;
  currency: string;
  items: Array<{ expenseId: string; amount: number }>;
}

/** Snapshot captured at enqueue (`notifications.email_context`), camelCased. All new fields are optional for old rows. */
export interface ReminderContextInput {
  totalAmount?: number | null;
  debtBreakdown?: ReminderDebtBreakdownItem[];
  groupBreakdown?: ReminderGroupBreakdownItem[];
  primaryCurrency?: string | null;
  senderDisplayName?: string | null;
  primaryGroupName?: string | null;
  computedAt?: string | null;
}

export interface BuildReminderViewModelInput {
  context: ReminderContextInput;
  recipient: { name?: string | null; hasAccount: boolean };
  appUrl?: string;
  notificationCreatedAt?: string | null;
  waitingClaims?: ReminderWaitingClaim[];
  content?: Partial<DebtReminderCopy>;
  now?: Date;
}

/** One person to pay. */
export interface ReminderViewModelLine {
  key: string;
  name: string;
  amountMinor: number;
  amountLabel: string;
  /** What the money was for: names of expenses, else of groups. */
  what: string | null;
  owedLabel: string;
  href: string;
  ctaLabel: string;
  pictureUrl: string;
  pictureAlt: string;
}

export type ReminderSkipReason = "multi_currency" | "zero_total" | "waiting";

export interface ReminderTotalMismatchWarning {
  type: "total_mismatch";
  snapshotMinor: number;
  computedMinor: number;
}

export interface ReminderViewModel {
  status: "ok" | "skip";
  reason?: ReminderSkipReason;
  currency: string;
  totalAmountMinor: number;
  totalLabel: string;
  counterpartyCount: number;
  /** Shown as full blocks with a picture. */
  blocks: ReminderViewModelLine[];
  /** Shown as rows under the blocks. */
  rows: ReminderViewModelLine[];
  rowCta: string;
  overflow: { label: string; href: string } | null;
  waitingNotes: string[];
  asOfLabel: string;
  subject: string;
  preheader: string;
  intro: string;
  footer: string[];
  logoUrl: string;
  variant: "registered" | "guest";
  warnings: ReminderTotalMismatchWarning[];
}

export interface InviteEmailInput {
  inviterName?: string | null;
  appUrl?: string;
  content?: Partial<InviteEmailContent>;
  now?: Date;
}

export type DebtReminderEmailContent = DebtReminderCopy;

/** The reminder email renders only from the enqueue snapshot; in-app `title`/`message` are never shown. */
export type DebtReminderEmailInput = BuildReminderViewModelInput;
