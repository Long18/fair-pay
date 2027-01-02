import { BrandScene } from "@/components/brand/brand-scene";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useOne, useList, useGo, useGetIdentity } from "@refinedev/core";
import { useInstantDelete } from "@/hooks/use-instant-mutation";
import { useLocation, useNavigate, useParams } from "react-router";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Expense, Attachment } from "../types";
import { AttachmentList } from "../components/attachment-list";
import { ExpenseSummaryCard } from "../components/expense-summary-card";
import { ExpenseHistory } from "../components/expense-history";
import { ExpenseSplitCard } from "../components/expense-split-card";
import { Profile } from "@/modules/profile/types";
import { Badge } from "@/components/ui/badge";
import type { CommentUser } from "../types/comments";
import { buildCommentParticipants } from "../utils/comment-helpers";
import { gooeyToast as toast } from "goey-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { formatCurrency, formatNumber } from "@/lib/locale-utils";
import { supabaseClient } from "@/utility/supabaseClient";
import { useTranslation } from "react-i18next";
import { isAdmin } from "@/lib/rbac";
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  PlusIcon,
  HomeIcon,
  PencilIcon,
  MessageSquareIcon,
  FileTextIcon,
  ChevronDownIcon,
} from "@/components/ui/icons";
import { SettleSplitDialog } from "../components/settle-split-dialog";
import { MarkdownComment } from "../components/markdown-comment";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { motion, AnimatePresence } from "framer-motion";
import { dispatchSettlementEvent } from "@/lib/settlement-events";
import { useQuery } from "@tanstack/react-query";
import { RecurringExpense } from "../types/recurring";
import { cn } from "@/lib/utils";
import { useHaptics } from "@/hooks/use-haptics";
import { useTrackEvent } from "@/hooks/use-track-event";
import { getPageSource } from "@/lib/journey-tracking/page-source";
import { useTrackOnce } from "@/hooks/use-track-once";
import { BubbleFace, RAIL, RailBubble } from "@/components/ui/floating-rail";
import { Paper, PeekingReceipt, Perforation } from "@/components/brand/paper";
import { ExpenseDiscussion } from "../components/expense-discussion";
import type { BillPerson } from "../components/bill-layout";
import { openClaim, openReportPaid } from "@/components/debts/claims/claim-events";
import { usePaymentClaims } from "@/hooks/balance/use-payment-claims";
import { onSettlementEvent } from "@/lib/settlement-events";
import { getSplitRemaining } from "@/modules/payments/hooks/use-balance-calculation";
import { currencyUnit } from "@/lib/format-utils";
import { PayHere } from "@/modules/payments/components/pay-here";
import { PageContainer } from "@/components/ui/page-container";

// Helper to transform split data from RPC response
const transformSplitData = (data: any[]) =>
  (data || []).map((split: any) => ({
    id: split.id,
    expense_id: split.expense_id,
    user_id: split.user_id,
    pending_email: split.pending_email,
    split_method: split.split_method,
    split_value: split.split_value,
    computed_amount: split.computed_amount,
    is_settled: split.is_settled,
    settled_amount: split.settled_amount,
    settled_at: split.settled_at,
    created_at: split.created_at,
    profiles: {
      id: split.user_id,
      full_name: split.full_name || split.pending_email,
      avatar_url: split.avatar_url,
    },
  }));

export const ExpenseShow = () => {
  const { id } = useParams<{ id: string }>();
  const go = useGo();
  const navigate = useNavigate();
  const { state: routeState } = useLocation();
  const cameFromDebts = Boolean((routeState as { from?: string } | null)?.from);
  const { t } = useTranslation();
  const { tap, success } = useHaptics();
  const { track } = useTrackEvent();
  const { outgoing } = usePaymentClaims();
  const { data: identity, isLoading: isLoadingIdentity } = useGetIdentity<Profile>();
  const [splits, setSplits] = useState<any[]>([]);
  const [isLoadingSplits, setIsLoadingSplits] = useState(true);
  const [settlingExpense, setSettlingExpense] = useState(false);
  const [settleAllDialogOpen, setSettleAllDialogOpen] = useState(false);
  const [settlingSplitId, setSettlingSplitId] = useState<string | null>(null);
  const [settleSplitDialogOpen, setSettleSplitDialogOpen] = useState(false);
  const [selectedSplit, setSelectedSplit] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const location = useLocation();

  // Scroll-to-comment from notification link hash (Facebook-style)
  useEffect(() => {
    const hash = location.hash;
    if (loading || !hash || !hash.startsWith("#comment-")) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("highlight-comment");
        setTimeout(() => el.classList.remove("highlight-comment"), 3000);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [loading, location.hash]);

  // Fetch recurring expense data linked to this expense (as template)
  const { data: recurringData } = useQuery({
    queryKey: ["recurring_for_expense", id],
    queryFn: async () => {
      const { data, error } = await supabaseClient
        .from("recurring_expenses")
        .select("*, expenses!template_expense_id(id, description, amount, currency)")
        .eq("template_expense_id", id!)
        .maybeSingle();
      if (error) {
        console.error("Error fetching recurring data:", error);
        return null;
      }
      return data as (RecurringExpense & { expenses?: any }) | null;
    },
    enabled: !!id,
    staleTime: 2 * 60 * 1000,
  });

  const { data: payoutRecipient } = useQuery({
    queryKey: ["expense", "payout-recipient", id],
    queryFn: async () => {
      const { data, error } = await supabaseClient.rpc("get_expense_payout_recipient", {
        p_expense_id: id!,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) return null;
      return {
        userId: row.user_id as string,
        fullName: row.full_name as string,
        usesModeratorPayout: row.uses_moderator_payout === true,
      };
    },
    enabled: !!id,
    staleTime: 60_000,
  });

  // Signed-in people read the row itself. Someone who only has the link gets the
  // public version, which leaves out anything private.
  const { query: expenseQuery } = useOne<Expense>({
    resource: "expenses",
    id: id!,
    meta: {
      select: "*, profiles!paid_by_user_id(id, full_name, avatar_url)",
    },
    queryOptions: { enabled: !!id && !!identity?.id },
  });
  const publicExpenseQuery = useQuery({
    queryKey: ["expense", "public", id],
    enabled: !!id && !isLoadingIdentity && (!identity?.id || expenseQuery.isError),
    queryFn: async () => {
      const { data, error } = await supabaseClient.rpc("get_expense_public", { p_expense_id: id! });
      if (error) throw new Error(error.message);
      return data as unknown as Expense | null;
    },
  });

  const refetchExpense = useCallback(() => {
    expenseQuery.refetch();
  }, [expenseQuery]);

  // Fetch splits via RPC
  const fetchSplits = useCallback(async (quiet = false) => {
    if (!id) return;
    if (!quiet) setIsLoadingSplits(true);
    try {
      const { data, error } = await supabaseClient.rpc("get_expense_splits_public", {
        p_expense_id: id,
      });
      if (error) {
        console.error("Error fetching splits:", error);
        setSplits([]);
      } else {
        setSplits(transformSplitData(data || []));
      }
    } finally {
      setIsLoadingSplits(false);
    }
  }, [id]);

  useEffect(() => {
    fetchSplits();
  }, [fetchSplits]);
  useEffect(() => onSettlementEvent(() => void fetchSplits(true)), [fetchSplits]);

  const { query: attachmentsQuery } = useList<Attachment>({
    resource: "attachments",
    filters: [{ field: "expense_id", operator: "eq", value: id }],
    meta: { select: "*, uploaded_by" },
    queryOptions: { refetchOnWindowFocus: true, refetchOnMount: "always" },
  });

  const deleteMutation = useInstantDelete();

  const isLoadingExpense = isLoadingIdentity || expenseQuery.isLoading || publicExpenseQuery.isLoading;
  const { data: attachmentsData } = attachmentsQuery;

  const expense: any = expenseQuery.data?.data ?? publicExpenseQuery.data;
  // Same array while nothing has loaded, or the sync effect below never settles
  const attachments = useMemo<Attachment[]>(() => attachmentsData?.data ?? [], [attachmentsData]);
  const [displayAttachments, setDisplayAttachments] = useState<Attachment[]>(attachments);

  const canEdit = expense?.created_by === identity?.id;
  const isPayer = expense?.paid_by_user_id === identity?.id;
  const isPaid = expense?.is_payment === true;

  // Detect loan pattern
  const isLoan = useMemo(() => {
    if (!expense || expense.context_type !== "friend" || splits.length !== 2) return false;
    const payerSplit = splits.find((s: any) => s.user_id === expense.paid_by_user_id);
    const borrowerSplit = splits.find((s: any) => s.user_id !== expense.paid_by_user_id);
    if (!payerSplit || !borrowerSplit) return false;
    return payerSplit.computed_amount === 0 && Math.abs(borrowerSplit.computed_amount - expense.amount) < 1;
  }, [expense, splits]);

  const borrowerName = useMemo(() => {
    if (!isLoan || !expense) return undefined;
    const borrowerSplit = splits.find((s: any) => s.user_id !== expense.paid_by_user_id);
    return borrowerSplit?.profiles?.full_name || undefined;
  }, [isLoan, expense, splits]);

  // User position calculations
  const userSplit = splits.find((s) => s.user_id === identity?.id);
  // What is still open, not the original share: paying must clear it
  const userIOwes = userSplit && !isPayer && !isPaid ? getSplitRemaining(userSplit) : 0;
  const userIsOwed = isPayer && !isPaid
    ? splits.filter((s) => s.user_id !== identity?.id).reduce((sum, s) => sum + getSplitRemaining(s), 0)
    : 0;
  const netPosition = userIsOwed - userIOwes;
  // Whoever paid the bill has covered their own share
  const viewerId = identity?.id;
  const payerId: string | undefined = expense?.paid_by_user_id;
  const pieces: BillPerson[] = useMemo(
    () =>
      splits
        .filter((s) => Number(s.computed_amount) > 0)
        .map((s) => {
          const share = Number(s.computed_amount);
          const covered = isPaid || s.user_id === payerId;
          return { id: s.id, name: s.profiles?.full_name || s.pending_email || t("profile.unknown"), share, paid: covered ? share : share - getSplitRemaining(s),
            me: !!viewerId && s.user_id === viewerId,
            payer: s.user_id === payerId,
            paidAt: s.settled_at,
            waiting: outgoing.some((claim) => claim.status === "waiting" && claim.items.some((item) => item.split_id === s.id)),
          };
        }),
    [splits, isPaid, payerId, viewerId, outgoing, t],
  );
  const openAmount = pieces.reduce((sum, piece) => sum + piece.share - piece.paid, 0);
  const openPeople = pieces.filter((piece) => piece.share - piece.paid > 0.01).map((piece) => ({ id: piece.id, name: piece.name, amount: piece.share - piece.paid }));
  const everyonePaid = pieces.length > 0 && openAmount <= 0.01;
  // The receipt smiles for a moment when money comes in
  const [cheering, setCheering] = useState(false);
  const lastOpen = useRef<number | null>(null);
  useEffect(() => {
    if (loading) return;
    const before = lastOpen.current;
    lastOpen.current = openAmount;
    if (before === null || openAmount >= before - 0.01) return;
    setCheering(true);
    const timer = setTimeout(() => setCheering(false), 1600);
    return () => clearTimeout(timer);
  }, [openAmount, loading]);
  const findWaitingClaim = (splitId: string) =>
    outgoing.find((claim) => claim.status === "waiting" && claim.items.some((item) => item.split_id === splitId));
  const ownClaim = userSplit ? findWaitingClaim(userSplit.id) : undefined;
  // There is one receipt on this page: it leaves the top edge to point at the pay button
  const [receiptMoved, setReceiptMoved] = useState(false);
  const payerName = expense?.profiles?.full_name || "Unknown";

  // Check admin status
  useEffect(() => {
    const checkAdminStatus = async () => {
      try {
        setUserIsAdmin(await isAdmin());
      } catch {
        setUserIsAdmin(false);
      }
    };
    if (identity?.id) checkAdminStatus();
  }, [identity?.id]);

  // Handle settle entire expense
  const handleSettleExpense = async () => {
    if (!expense?.id) return;
    track({ eventName: 'expense_settle_all_button_clicked', expenseId: expense?.id });
    setSettlingExpense(true);
    try {
      const { data, error } = await supabaseClient.rpc("settle_all_splits", {
        p_expense_id: expense.id,
      });
      if (error) throw error;
      const splitsUpdated = data?.splits_updated || 0;
      const alreadyPaid = data?.already_paid || 0;
      toast.success(
        t("expenses.settleAllSuccess", {
          splitsUpdated,
          alreadyPaid,
          totalSplits: splitsUpdated + alreadyPaid,
          defaultValue: `Settled ${splitsUpdated} of ${splitsUpdated + alreadyPaid} splits. ${alreadyPaid} already paid.`,
        })
      );
      track({ eventName: 'expense_settle_success', expenseId: expense?.id, resultStatus: 'success' });
      success();
      refetchExpense();
      await fetchSplits(true);
      setSettleAllDialogOpen(false);
      dispatchSettlementEvent();
    } catch (error: any) {
      console.error("Error settling expense:", error);
      toast.error(
        t("expenses.settleError", { defaultValue: `Failed to settle: ${error.message}` })
      );
      track({ eventName: 'expense_settle_failed', expenseId: expense?.id, resultStatus: 'failed', errorCode: error.message });
    } finally {
      setSettlingExpense(false);
    }
  };

  /** The person who owes hands over a slip for their share; it is paid once the payer confirms. */
  const handleMarkMySharePaid = (split: any) => {
    const sent = findWaitingClaim(split.id);
    if (sent) openClaim(sent.id);
    else openReportPaid({ creditorId: expense.paid_by_user_id, creditorName: payerName, splitIds: [split.id], only: true, offset: false });
  };

  // Handle settle individual split
  const handleSettleSplit = async (amount: number) => {
    if (!selectedSplit) return;
    setSettlingSplitId(selectedSplit.id);
    try {
      const { error } = await supabaseClient.rpc("settle_split", {
        p_split_id: selectedSplit.id,
        p_amount: amount,
      });
      if (error) throw error;
      const isPartial = amount < selectedSplit.computed_amount;
      toast.success(
        isPartial
          ? t("expenses.partialSettleSuccess", {
              userName: selectedSplit.profiles?.full_name,
              amount: formatNumber(amount),
              currency: currencyUnit(expense.currency),
              defaultValue: `Partial payment of ${formatNumber(amount)} ${expense.currency} from ${selectedSplit.profiles?.full_name} marked as received`,
            })
          : t("expenses.splitSettleSuccess", {
              userName: selectedSplit.profiles?.full_name,
              defaultValue: `Payment from ${selectedSplit.profiles?.full_name} marked as received`,
            })
      );
      success();
      await fetchSplits(true);
      setSettleSplitDialogOpen(false);
      setSelectedSplit(null);
      dispatchSettlementEvent();
    } catch (error: any) {
      console.error("Error settling split:", error);
      toast.error(
        t("expenses.splitSettleError", {
          message: error.message,
          defaultValue: `Failed to settle: ${error.message}`,
        })
      );
    } finally {
      setSettlingSplitId(null);
    }
  };

  const openSettleDialog = (split: any) => {
    tap();
    track({ eventName: 'expense_settle_button_clicked', expenseId: expense?.id });
    setSelectedSplit(split);
    setSettleSplitDialogOpen(true);
  };

  // Sync displayAttachments with fetched attachments
  useEffect(() => {
    setDisplayAttachments(attachments);
  }, [attachments]);

  // Handle loading state
  useEffect(() => {
    if (!isLoadingExpense && !isLoadingSplits) {
      const timer = setTimeout(() => setLoading(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isLoadingExpense, isLoadingSplits]);

  // Track expense detail view
  useEffect(() => {
    if (!loading && expense?.id) {
      track({ eventName: 'expense_detail_opened', expenseId: expense.id, flowName: 'debt-view', stepName: 'expense', properties: { context: expense.group_id ? 'group' : 'friend', viewer_role: isPayer ? 'payer' : userSplit ? 'participant' : 'viewer', source: getPageSource() } });
    }
  }, [loading, expense?.id]);

  useTrackOnce({
    subject: id,
    ready: !loading && !expense,
    build: (loadMs) => ({
      eventName: 'data_load_failed',
      flowName: 'debt-view',
      stepName: 'expense',
      properties: { resource: 'expense', load_ms: loadMs },
    }),
  });

  const handleAttachmentDelete = (attachmentId: string) => {
    setDisplayAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
  };

  const handleDelete = () => {
    if (!expense?.id) return;
    track({ eventName: 'expense_delete_button_clicked', expenseId: expense?.id });
    deleteMutation.mutate(
      { resource: "expenses", id: expense.id },
      {
        onSuccess: () => {
          track({ eventName: 'expense_delete_success', expenseId: expense?.id, resultStatus: 'success' });
          toast.success(t("expenses.deleted"));
          if (expense.group_id) {
            go({ to: `/groups/show/${expense.group_id}` });
          } else if (expense.friendship_id) {
            go({ to: `/friends/${expense.friendship_id}` });
          } else {
            go({ to: `/` });
          }
        },
        onError: (error) => {
          track({ eventName: 'expense_delete_failed', expenseId: expense?.id, resultStatus: 'failed', errorCode: error.message });
          toast.error(t("expenses.deleteFailed", { message: error.message }));
        },
      }
    );
  };

  // Sort splits: unpaid → partial → paid, current user first within same status
  const sortedSplits = useMemo(() => {
    return splits.slice().sort((a: any, b: any) => {
      const aSettled = a.is_settled || isPaid;
      const bSettled = b.is_settled || isPaid;
      const aPartial = a.is_settled && a.settled_amount < a.computed_amount;
      const bPartial = b.is_settled && b.settled_amount < b.computed_amount;
      const aStatus = aSettled ? (aPartial ? 1 : 2) : 0;
      const bStatus = bSettled ? (bPartial ? 1 : 2) : 0;
      if (aStatus !== bStatus) return aStatus - bStatus;
      const aIsCurrentUser = a.user_id === identity?.id;
      const bIsCurrentUser = b.user_id === identity?.id;
      if (aIsCurrentUser && !bIsCurrentUser) return -1;
      if (!aIsCurrentUser && bIsCurrentUser) return 1;
      return 0;
    });
  }, [splits, isPaid, identity?.id]);

  const hasNotes = !!(expense?.comment || displayAttachments.length > 0);
  const notesCount = displayAttachments.length + (expense?.comment ? 1 : 0);

  // Build participants list for comment @mentions
  const commentParticipants: CommentUser[] = useMemo(
    () => buildCommentParticipants(expense, splits),
    [expense, splits],
  );

  const currentCommentUser: CommentUser | null = identity
    ? { id: identity.id, full_name: identity.full_name || "", avatar_url: identity.avatar_url || null }
    : null;

  if (!isLoadingExpense && !expense) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        <BrandScene name="lost" className="mx-auto mb-3" />
        <p>{t("expenses.notFound", "This expense does not exist, or you cannot view it.")}</p>
        <Button variant="outline" className="mt-5 h-11 rounded-xl px-5" onClick={() => { tap(); go({ to: "/" }); }}>
          <HomeIcon className="h-4 w-4" />
          {t("expenses.backHome")}
        </Button>
      </div>
    );
  }

  // Skeleton loading state
  if (isLoadingExpense || isLoadingSplits || !expense || loading) {
    return (
      <PageContainer padding="none" variant="narrow" className="max-w-[47.5rem] pb-24 md:pb-10">
        <Skeleton className="h-5 w-40" />
        <Paper className="mt-[3.75rem] pb-6 pt-6 md:mt-[5.25rem] md:pt-8">
          <Skeleton className="h-9 w-3/5" />
          <Skeleton className="mt-2 h-4 w-40" />
          <Skeleton className="mt-5 h-12 w-64 max-w-full" />
          <Skeleton className="mt-5 h-[10.5rem] w-full rounded-2xl md:h-[8.75rem]" />
          <Perforation className="my-6" />
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-11 rounded-full" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="ml-auto h-5 w-24" />
              </div>
            ))}
          </div>
        </Paper>
      </PageContainer>
    );
  }

  const newExpenseUrl = expense.group_id
    ? `/expenses/create?groupId=${expense.group_id}`
    : expense.friendship_id
      ? `/expenses/create?friendshipId=${expense.friendship_id}`
      : `/expenses/create`;

  return (
    <PageContainer padding="none" variant="narrow" className="max-w-[47.5rem] pb-24 md:pb-10">
      {/* Breadcrumb Navigation */}
      <Breadcrumb className="pr-36 md:pr-56">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink
              href="/"
              onClick={(e) => {
                e.preventDefault();
                tap();
                go({ to: "/" });
              }}
            >
              <HomeIcon className="h-4 w-4" />
              <span className="sr-only">Home</span>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink
              href="#"
              onClick={(e) => {
                e.preventDefault();
                tap();
                if (expense.group_id) {
                  go({ to: `/groups/show/${expense.group_id}` });
                } else if (expense.friendship_id) {
                  go({ to: `/friends/${expense.friendship_id}` });
                }
              }}
            >
              {expense.group_id
                ? t("common.group", "Group")
                : t("common.friend", "Friend")}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <span className="text-muted-foreground">{expense.description}</span>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="space-y-4"
      >
        {/* 1. One receipt: what it was, how much is in, who still owes */}
        <Paper className="mt-[3.75rem] pb-4 pt-6 md:mt-[5.25rem] md:pb-6 md:pt-8">
          <PeekingReceipt mood={everyonePaid || cheering ? "happy" : "open"} away={receiptMoved} />
          <ExpenseSummaryCard
            expense={expense}
            canEdit={canEdit}
            isLoan={isLoan}
            borrowerName={borrowerName}
            recurringData={recurringData}
            everyonePaid={everyonePaid}
            people={pieces}
            userPosition={
              identity?.id && userSplit
                ? {
                    iOwe: userIOwes,
                    iAmOwed: userIsOwed,
                    netPosition,
                    isSettled: netPosition === 0,
                  }
                : undefined
            }
            onEdit={() => go({ to: `/expenses/edit/${expense.id}` })}
            onDelete={handleDelete}
            guestPay={
              !isLoadingIdentity && !identity?.id && openPeople.length > 0
                ? {
                    people: openPeople.length,
                    amount: openAmount,
                    pay: (
                      <PayHere
                        payeeId={payoutRecipient?.userId ?? expense.paid_by_user_id}
                        payeeName={payoutRecipient?.fullName ?? payerName}
                        creditorName={payerName}
                        amount={0}
                        currency={expense.currency}
                        note={`FairPay: ${expense.id.slice(0, 8)}`}
                        guest={{ expenseId: expense.id, people: openPeople }}
                        onShow={setReceiptMoved}
                      />
                    ),
                  }
                : undefined
            }
            pay={
              userIOwes > 0 && identity?.id ? (
                <>
                  {ownClaim ? null : (
                    <PayHere
                      payeeId={payoutRecipient?.userId ?? expense.paid_by_user_id}
                      payeeName={payoutRecipient?.fullName ?? payerName}
                      creditorName={payerName}
                      amount={userIOwes}
                      currency={expense.currency}
                      note={`FairPay: ${expense.id.slice(0, 8)}`}
                      onShow={setReceiptMoved}
                      sepay={payoutRecipient?.usesModeratorPayout ? undefined : { type: "EXPENSE", id: expense.id, onPaid: () => { refetchExpense(); void fetchSplits(true); } }}
                      onTransferred={() => handleMarkMySharePaid(userSplit)}
                    />
                  )}
                  <Button variant="outline" className="mt-2 h-11 w-full rounded-2xl bg-card font-semibold" onClick={() => { tap(); handleMarkMySharePaid(userSplit); }}>
                    <CheckCircle2Icon className="size-4" />
                    {ownClaim ? t("claims.waitingShort") : t("debts.iPaid", "I paid")}
                  </Button>
                </>
              ) : null
            }
          />

          <Perforation className="my-6" />

          <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{t("expenses.receipt.splitFor", { count: splits.length })}</h2>
            {userIsAdmin &&
              !isPaid &&
              splits.some((s) => !s.is_settled && s.user_id !== identity?.id) && (
                <AlertDialog
                  open={settleAllDialogOpen}
                  onOpenChange={setSettleAllDialogOpen}
                >
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-11 rounded-xl px-4 text-sm font-semibold"
                    >
                      {t("expenses.settleAll", "Settle All")}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="rounded-xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {t("expenses.settleAllTitle", "Settle All Unpaid Splits?")}
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {(() => {
                          const unpaidCount = splits.filter(
                            (s) =>
                              !s.is_settled ||
                              s.settled_amount < s.computed_amount
                          ).length;
                          const alreadyPaidCount = splits.filter(
                            (s) =>
                              s.is_settled &&
                              s.settled_amount >= s.computed_amount
                          ).length;
                          return t("expenses.settleAllDescription", {
                            unpaidCount,
                            alreadyPaidCount,
                            description: expense.description,
                            amount: formatCurrency(expense.amount, expense.currency),
                            defaultValue: `Mark ${unpaidCount} unpaid split${unpaidCount !== 1 ? "s" : ""} as settled? ${alreadyPaidCount} split${alreadyPaidCount !== 1 ? "s are" : " is"} already paid and will remain unchanged.`,
                          });
                        })()}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={settlingExpense}>
                        {t("common.cancel", "Cancel")}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleSettleExpense}
                        disabled={settlingExpense}
                        className="min-h-11"
                      >
                        {settlingExpense ? (
                          <>
                            <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                            {t("expenses.settling", "Settling...")}
                          </>
                        ) : (
                          <>
                            <CheckCircle2Icon className="h-4 w-4 mr-2" />
                            {t("expenses.confirmSettle", "Confirm")}
                          </>
                        )}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
          </div>
          <AnimatePresence mode="popLayout">
            {sortedSplits.map((split: any, index: number) => {
              const isCurrentUserSplit = split.user_id === identity?.id;
              const isSplitSettled = isPaid || getSplitRemaining(split) <= 0.01;
              // The person who owes marks their own share. The payer can only do it
              // for someone invited by email who has no account yet.
              const canSettle =
                !isSplitSettled &&
                !isCurrentUserSplit &&
                (userIsAdmin || (isPayer && !split.user_id));

              return (
                <motion.div
                  key={split.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: index * 0.03 }}
                >
                  {index > 0 ? <Perforation /> : null}
                  <ExpenseSplitCard
                    split={split}
                    expense={expense}
                    isCurrentUser={isCurrentUserSplit}
                    paidTheBill={split.user_id === expense.paid_by_user_id}
                    canSettle={canSettle}
                    isSettling={settlingSplitId === split.id}
                    isLoan={isLoan}
                    onSettle={openSettleDialog}
                    isWaiting={!!findWaitingClaim(split.id)}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </Paper>

        {/* 2. Discussion, after the money */}
        <ExpenseDiscussion
          expenseId={expense.id}
          currentUser={currentCommentUser}
          participants={commentParticipants}
          initialExpanded={window.location.hash.startsWith("#comment-")}
        />

        {/* 3. Notes & Attachments — collapsible */}
        {hasNotes ? (
          <Card className="rounded-[1.25rem] border-0 py-0 shadow-none">
            <button
              type="button"
              className="flex min-h-14 w-full cursor-pointer items-center justify-between rounded-[1.25rem] px-[1.125rem] transition-colors hover:bg-muted/30 md:px-8"
              onClick={() => { tap(); setNotesOpen(!notesOpen); }}
              aria-expanded={notesOpen}
            >
              <div className="flex items-center gap-2">
                <MessageSquareIcon className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">
                  {t("expenses.receiptsBillsComments", "Receipts, Bills & Comments")}
                </span>
                <Badge variant="secondary" className="text-xs">
                  {notesCount}
                </Badge>
              </div>
              <ChevronDownIcon
                className={cn(
                  "h-4 w-4 text-muted-foreground transition-transform duration-200",
                  notesOpen && "rotate-180"
                )}
              />
            </button>
            {notesOpen && (
              <CardContent className="space-y-4 px-[1.125rem] pb-5 pt-0 md:px-8">
                <Separator />
                {expense.comment && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {t("expenses.comment", "Comment")}
                    </h3>
                    <div className="p-3 bg-muted/30 rounded-lg border text-sm">
                      <MarkdownComment content={expense.comment} />
                    </div>
                  </div>
                )}
                {expense.comment && displayAttachments.length > 0 && <Separator />}
                {displayAttachments.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {t("expenses.receiptsAndBills", "Receipts & Bills")} (
                      {displayAttachments.length})
                    </h3>
                    <AttachmentList
                      attachments={displayAttachments}
                      canDelete={canEdit}
                      onDelete={handleAttachmentDelete}
                    />
                  </div>
                )}
              </CardContent>
            )}
          </Card>
        ) : (
          canEdit && (
            <button
              type="button"
              className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-[1.25rem] border-2 border-dashed px-4 text-sm font-semibold text-muted-foreground hover:text-foreground hover:border-primary/30 hover:bg-muted/20 transition-colors"
              onClick={() => { tap(); track({ eventName: 'expense_edit_button_clicked', expenseId: expense?.id }); go({ to: `/expenses/edit/${expense.id}` }); }}
            >
              <FileTextIcon className="h-4 w-4" />
              {t("expenses.addDocuments", "Add Documents")}
            </button>
          )
        )}

        {identity?.id && <ExpenseHistory expenseId={expense.id} currency={expense.currency} />}
      </motion.div>

      {/* Settle Split Dialog */}
      {selectedSplit && (
        <SettleSplitDialog
          open={settleSplitDialogOpen}
          onOpenChange={setSettleSplitDialogOpen}
          userName={selectedSplit.profiles?.full_name || t("profile.unknown")}
          computedAmount={
            selectedSplit.computed_amount - (selectedSplit.settled_amount || 0)
          }
          currency={expense.currency}
          onConfirm={handleSettleSplit}
          isSettling={settlingSplitId === selectedSplit.id}
        />
      )}

      {/* Mobile Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 md:hidden bg-background/95 backdrop-blur-md border-t shadow-lg z-40">
        <div className="grid auto-cols-fr grid-flow-col gap-1 p-2">
          <Button
            variant="ghost"
            size="sm"
            className="flex flex-col gap-1 h-auto py-2"
            onClick={() => {
              tap();
              // Opened from someone's debts: go back to that list, not to the group
              if (cameFromDebts) {
                navigate(-1);
              } else if (expense.group_id) {
                go({ to: `/groups/show/${expense.group_id}` });
              } else if (expense.friendship_id) {
                go({ to: `/friends/${expense.friendship_id}` });
              } else {
                go({ to: "/" });
              }
            }}
          >
            <ArrowLeftIcon className="h-5 w-5" />
            <span className="text-xs">{t("common.back", "Back")}</span>
          </Button>
          {canEdit && (
            <Button
              variant="ghost"
              size="sm"
              className="flex flex-col gap-1 h-auto py-2"
              onClick={() => { tap(); track({ eventName: 'expense_edit_button_clicked', expenseId: expense?.id }); go({ to: `/expenses/edit/${expense.id}` }); }}
            >
              <PencilIcon className="h-5 w-5" />
              <span className="text-xs">{t("common.edit", "Edit")}</span>
            </Button>
          )}
          {identity?.id && (
          <Button
            variant="ghost"
            size="sm"
            className="flex flex-col gap-1 h-auto py-2"
            onClick={() => { tap(); go({ to: newExpenseUrl }); }}
          >
            <PlusIcon className="h-5 w-5" />
            <span className="text-xs">{t("expenses.newExpense", "New")}</span>
          </Button>
          )}
        </div>
      </div>

      {/* Same place and character as the quick menu on Home; here it goes straight to a new expense */}
      {identity?.id && (
        <RailBubble
          {...RAIL.quick}
          label={t("expenses.newExpense", "New expense")}
          className="max-md:hidden"
          onPress={() => {
            tap();
            go({ to: newExpenseUrl });
          }}
        >
          <BubbleFace who="quick" />
        </RailBubble>
      )}
    </PageContainer>
  );
};
