/** Opens the slips from anywhere, so every "I paid" button leads to the same place. */
const OPEN_CLAIM = "fairpay:open-claim";
const OPEN_REPORT = "fairpay:report-paid";

export interface ReportRequest {
  creditorId: string;
  creditorName?: string;
  /** Only debts inside this group. */
  groupId?: string;
  /** Start with these items; the others can be tapped in. */
  splitIds?: string[];
  /** Show nothing but `splitIds`. */
  only?: boolean;
  currency?: string;
  /** Square off what the creditor owes back. Off when paying picked items only. */
  offset?: boolean;
  onSent?: () => void;
}

function listen<T>(name: string, run: (detail: T) => void) {
  const handler = (event: Event) => run((event as CustomEvent<T>).detail);
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}

export const openClaim = (id: string) => window.dispatchEvent(new CustomEvent(OPEN_CLAIM, { detail: id }));
export const onOpenClaim = (run: (id: string) => void) => listen<string>(OPEN_CLAIM, run);
export const openReportPaid = (request: ReportRequest) =>
  window.dispatchEvent(new CustomEvent(OPEN_REPORT, { detail: request }));
export const onOpenReportPaid = (run: (request: ReportRequest) => void) => listen<ReportRequest>(OPEN_REPORT, run);
