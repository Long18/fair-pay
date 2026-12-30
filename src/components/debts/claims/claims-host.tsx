import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { gooeyToast as toast } from "goey-toast";
import { loadClaimable, usePaymentClaims, usePaymentClaimsLive, type Claimable } from "@/hooks/balance/use-payment-claims";
import { onOpenClaim, openClaim, onOpenReportPaid, type ReportRequest } from "./claim-events";
import { isPutOff, putOff } from "./claim-rules";
import type { ClaimStatus, PaymentClaim } from "./types";

const ReportPaidSheet = lazy(() => import("./report-paid-sheet").then((m) => ({ default: m.ReportPaidSheet })));
const ConfirmReceivedSheet = lazy(() => import("./confirm-received-sheet").then((m) => ({ default: m.ConfirmReceivedSheet })));
const ClaimSlip = lazy(() => import("./claim-slip").then((m) => ({ default: m.ClaimSlip })));

/** Do not interrupt someone who is filling something in. */
const isBusy = (path: string) =>
  /\/(create|edit|new|admin)(\/|$)/.test(path) || !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');

/** Mounted once in the layout: every slip in the app is shown from here. */
export function ClaimsHost() {
  usePaymentClaimsLive();
  return (
    <Suspense fallback={null}>
      <ReportPaid />
      <ConfirmReceived />
      <MySlip />
    </Suspense>
  );
}

function ReportPaid() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<{ request: ReportRequest; claimable: Claimable } | null>(null);
  const loading = useRef(false);
  const { outgoing } = usePaymentClaims();
  const latest = useRef(outgoing);
  useEffect(() => { latest.current = outgoing; }, [outgoing]);

  useEffect(
    () =>
      onOpenReportPaid(async (request) => {
        if (loading.current) return;
        loading.current = true;
        try {
          const claimable = await loadClaimable(request.creditorId, request.groupId, request.offset ?? true);
          const { splitIds, only, currency } = request;
          const payable = claimable.items.some((item) => (!only || splitIds?.includes(item.split_id)) && (!currency || item.currency === currency));
          const sent = latest.current.find((claim) => claim.to_id === request.creditorId && claim.status === "waiting");
          if (payable) setOpen({ request, claimable });
          else if (sent) openClaim(sent.id);
          else toast.info(t("debts.paidNothingDue"));
        } catch (error) {
          toast.error(t("claims.failed", { message: error instanceof Error ? error.message : "" }));
        } finally {
          loading.current = false;
        }
      }),
    [t],
  );
  return open ? <ReportPaidSheet {...open} onClose={() => setOpen(null)} /> : null;
}

function ConfirmReceived() {
  const { incoming, answer, answerText, offerUndo, undo } = usePaymentClaims();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  // Kept apart from the list: an answered claim leaves the list while its slip is still closing.
  const [showing, setShowing] = useState<PaymentClaim | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [answered, setAnswered] = useState(0);
  const [previous, setPrevious] = useState<{ claim: PaymentClaim; received: number } | null>(null);

  useEffect(() => onOpenClaim(setAsked), []);
  const linked = params.get("claim");
  const queue = incoming.filter((claim) => claim.id !== showing?.id && !skipped.has(claim.id) && !isPutOff(claim.id));
  const wanted = incoming.find((claim) => claim.id === linked || claim.id === asked);
  const next = wanted ?? queue[0];
  useEffect(() => {
    if (showing || !next) return;
    const show = () => {
      if (!wanted && answered === 0 && isBusy(pathname)) return false;
      setShowing(next);
      setAsked(null);
      if (linked) setParams((old) => { old.delete("claim"); return old; }, { replace: true });
      return true;
    };
    if (show()) return;
    const timer = setInterval(() => { if (show()) clearInterval(timer); }, 1500);
    return () => clearInterval(timer);
  }, [showing, next, wanted, answered, pathname, linked, setParams]);

  if (!showing) return null;
  const isLast = queue.length === 0;
  const close = () => {
    setShowing(null);
    if (isLast) { setAnswered(0); setPrevious(null); }
  };
  return (
    <ConfirmReceivedSheet
      key={showing.id}
      claim={showing}
      position={answered + 1}
      count={answered + 1 + queue.length}
      previous={previous && {
        text: answerText(previous.claim, previous.received),
        undo: async () => {
          if (!(await undo(previous.claim))) return;
          setPrevious(null);
          setAnswered((n) => Math.max(0, n - 1));
          setShowing(previous.claim);
        },
      }}
      onAnswer={(received) => answer(showing, received)}
      onDone={(received) => {
        if (isLast) offerUndo(showing, received);
        else { setPrevious({ claim: showing, received }); setAnswered((n) => n + 1); }
        close();
      }}
      onLater={() => {
        putOff(showing.id);
        setSkipped((old) => new Set(old).add(showing.id));
        setPrevious(null);
        if (!isLast) setAnswered((n) => n + 1);
        close();
      }}
    />
  );
}

/** For the debtor: the slip while it waits, and the moment the answer reaches it. */
function MySlip() {
  const { outgoing, withdraw } = usePaymentClaims();
  const { pathname } = useLocation();
  const [openId, setOpenId] = useState<string | null>(null);
  const seen = useRef<Record<string, ClaimStatus>>({});

  useEffect(() => onOpenClaim(setOpenId), []);
  useEffect(() => {
    for (const claim of outgoing) {
      const answeredNow = seen.current[claim.id] === "waiting" && ["confirmed", "short", "rejected"].includes(claim.status);
      if (answeredNow && pathname === `/debts/${claim.to_id}`) setOpenId(claim.id);
      seen.current[claim.id] = claim.status;
    }
  }, [outgoing, pathname]);

  const close = useCallback(() => setOpenId(null), []);
  const claim = outgoing.find((c) => c.id === openId && c.status !== "withdrawn" && c.status !== "cancelled");
  return claim ? <ClaimSlip key={claim.id} claim={claim} onClose={close} onWithdraw={() => void withdraw(claim)} /> : null;
}
