import { BrandScene } from "@/components/brand/brand-scene";
import { useMemo, useState, useCallback } from "react";
import { useTable } from "@refinedev/react-table";
import { useGetIdentity, useList, type CrudFilters } from "@refinedev/core";
import { useInstantCreate, useInstantUpdate, useInstantDelete } from "@/hooks/use-instant-mutation";
import type { ColumnDef } from "@tanstack/react-table";
import { gooeyToast as toast } from "goey-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyMedia,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty";
import {
  CreditCardIcon,
  MoreHorizontalIcon,
  PlusIcon,
  PencilIcon,
} from "@/components/ui/icons";
import { AdminPageToolbar } from "@/modules/admin/components/AdminPageToolbar";
import { AdminFilterChips } from "@/modules/admin/components/AdminFilterChips";
import { AdminMasterDetail } from "@/modules/admin/components/AdminMasterDetail";
import { formatDate, formatNumber } from "@/lib/locale-utils";
import type { Profile } from "@/modules/profile/types";
import {
  AdminMobileCard,
  AdminMobileCards,
  AdminMobilePagination,
} from "../../components/AdminMobileCards";
import { useHaptics } from "@/hooks/use-haptics";
import { useAdminTranslation } from "../../i18n";
import { RecordPending } from "../../components/RecordPending";
import { pageFromUrl, useAdminParams, usePageInUrl, useTypedParam } from "../../hooks/use-admin-params";
import { useOpenRecord } from "../../hooks/use-open-record";
import { DeleteConfirmDialog } from "./shared-ui";
import { PaymentDetailFooter, PaymentDetailPanel } from "./payment-detail-panel";
import { CreatePaymentDialog, EditPaymentDialog } from "./payment-form-dialogs";
import { FilterPopoverForm, type FilterField } from "./filter-form";
import { RefineDataGrid, RefineDataGridPager } from "./refine-data-grid";
import { DEFAULT_PAGE_SIZE } from "./grid-config";
import { relationOne } from "./helpers";
import type {
  GroupOption,
  PaymentFormPayload,
  PaymentRecord,
  PaymentRow,
  ProfileOption,
} from "./types";
import { currencyUnit } from "@/lib/format-utils";

const PAYMENT_SELECT =
  "*, from:profiles!payments_from_user_fkey(full_name, avatar_url), to:profiles!payments_to_user_fkey(full_name, avatar_url), groups(name), friendships(id, user_a, user_b, user_a_profile:profiles!user_a(full_name), user_b_profile:profiles!user_b(full_name))";

function toPaymentRow(payment: PaymentRecord, tAdmin: (key: string) => string): PaymentRow {
  const friendship = relationOne(payment.friendships);
  const friendshipUserA = relationOne(friendship?.user_a_profile);
  const friendshipUserB = relationOne(friendship?.user_b_profile);
  return {
    id: payment.id,
    from_user_id: payment.from_user,
    from_user_name: payment.from?.full_name ?? tAdmin("common.unknown"),
    from_user_avatar: payment.from?.avatar_url ?? null,
    to_user_id: payment.to_user,
    to_user_name: payment.to?.full_name ?? tAdmin("common.unknown"),
    to_user_avatar: payment.to?.avatar_url ?? null,
    amount: payment.amount ?? 0,
    currency: payment.currency ?? "VND",
    context_type: payment.context_type,
    group_id: payment.group_id,
    group_name: payment.groups?.name ?? null,
    friendship_id: payment.friendship_id ?? null,
    friendship_name: friendship
      ? `${friendshipUserA?.full_name ?? tAdmin("people.userA")} - ${friendshipUserB?.full_name ?? tAdmin("people.userB")}`
      : null,
    payment_date: payment.payment_date,
    note: payment.note,
    created_at: payment.created_at,
  };
}

export function PaymentsTab({ moderatorMode }: { moderatorMode: boolean }) {
  const { tAdmin } = useAdminTranslation();
  const { data: identity } = useGetIdentity<Profile>();
  const deleteMutation = useInstantDelete();
  const createMutation = useInstantCreate();
  const updateMutation = useInstantUpdate();

  const { params, set } = useAdminParams();
  const search = useTypedParam("q");
  const from = useTypedParam("from");
  const to = useTypedParam("to");
  const [showFilters, setShowFilters] = useState(false);
  const personFilter = params.get("person") ?? "all";
  const groupFilter = params.get("group") ?? "all";
  const senderFilter = params.get("sender") ?? "all";
  const receiverFilter = params.get("receiver") ?? "all";

  const [deletePayment, setDeletePayment] = useState<PaymentRow | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editPayment, setEditPayment] = useState<PaymentRow | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const { tap, success, warning } = useHaptics();

  const { query: groupsQuery } = useList({ resource: "groups", pagination: { pageSize: 200 }, meta: { select: "id, name" } });
  const groups = (groupsQuery.data?.data ?? []) as GroupOption[];

  const { query: profilesQuery } = useList({ resource: "profiles", pagination: { pageSize: 200 }, meta: { select: "id, full_name" } });
  const profiles = (profilesQuery.data?.data ?? []) as ProfileOption[];

  const filters = useMemo<CrudFilters>(() => {
    const f: CrudFilters = [];
    if (moderatorMode && identity?.id) f.push({ field: "created_by", operator: "eq", value: identity.id });
    if (search.settled) f.push({ field: "note", operator: "contains", value: search.settled });
    if (personFilter !== "all") {
      f.push({
        operator: "or",
        value: [
          { field: "from_user", operator: "eq", value: personFilter },
          { field: "to_user", operator: "eq", value: personFilter },
        ],
      });
    }
    if (groupFilter !== "all") f.push({ field: "group_id", operator: "eq", value: groupFilter });
    if (senderFilter !== "all") f.push({ field: "from_user", operator: "eq", value: senderFilter });
    if (receiverFilter !== "all") f.push({ field: "to_user", operator: "eq", value: receiverFilter });
    if (from.settled) f.push({ field: "payment_date", operator: "gte", value: from.settled });
    if (to.settled) f.push({ field: "payment_date", operator: "lte", value: to.settled });
    return f;
  }, [search.settled, personFilter, groupFilter, senderFilter, receiverFilter, from.settled, to.settled, identity, moderatorMode]);

  const openDetail = useCallback((payment: PaymentRow) => {
    tap();
    set({ id: payment.id });
  }, [set, tap]);

  const columns = useMemo<ColumnDef<PaymentRow>[]>(() => [
    {
      id: "from_user", header: tAdmin("transactions.payments.sender"), accessorKey: "from_user_name", size: 180, enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={row.original.from_user_avatar ?? undefined} alt={row.original.from_user_name} />
            <AvatarFallback className="text-xs">{row.original.from_user_name?.[0]?.toUpperCase() ?? "?"}</AvatarFallback>
          </Avatar>
          <span className="text-sm">{row.original.from_user_name}</span>
        </div>
      ),
    },
    {
      id: "to_user", header: tAdmin("transactions.payments.receiver"), accessorKey: "to_user_name", size: 180, enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={row.original.to_user_avatar ?? undefined} alt={row.original.to_user_name} />
            <AvatarFallback className="text-xs">{row.original.to_user_name?.[0]?.toUpperCase() ?? "?"}</AvatarFallback>
          </Avatar>
          <span className="text-sm">{row.original.to_user_name}</span>
        </div>
      ),
    },
    {
      id: "amount", header: () => <div className="text-right">{tAdmin("common.amount")}</div>, accessorKey: "amount", size: 140,
      cell: ({ row }) => <div className="text-right font-mono tabular-nums">{formatNumber(row.original.amount)}</div>,
    },
    {
      id: "group", header: tAdmin("transactions.expenses.context"), accessorKey: "group_name", size: 140, enableSorting: false,
      cell: ({ row }) => <span className="text-sm">{row.original.group_name ?? row.original.friendship_name ?? tAdmin("context.friends")}</span>,
    },
    {
      id: "payment_date", header: tAdmin("common.date"), accessorKey: "payment_date", size: 110,
      cell: ({ getValue }) => formatDate(getValue() as string),
    },
    {
      id: "context_type", header: tAdmin("transactions.payments.method"), accessorKey: "context_type", size: 120, enableSorting: false,
      cell: ({ row }) => (
        <Badge className={
          row.original.context_type === "group"
            ? "bg-[var(--status-info-bg)] text-[var(--status-info-foreground)] border-[var(--status-info-border)]"
            : "bg-[var(--status-success-bg)] text-[var(--status-success-foreground)] border-[var(--status-success-border)]"
        }>{row.original.context_type === "group" ? tAdmin("context.group") : tAdmin("context.friends")}</Badge>
      ),
    },
    {
      id: "actions", header: "", size: 48, enableSorting: false,
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={tAdmin("common.actions")}><MoreHorizontalIcon className="h-4 w-4" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openDetail(row.original)}>{tAdmin("common.details")}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { tap(); setEditPayment(row.original); setEditDialogOpen(true); }}><PencilIcon className="mr-2 h-4 w-4" />{tAdmin("common.edit")}</DropdownMenuItem>
            {!moderatorMode ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { warning(); setDeletePayment(row.original); setDeleteDialogOpen(true); }} className="text-destructive">{tAdmin("common.delete")}</DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ], [moderatorMode, openDetail, tap, tAdmin, warning]);

  const table = useTable<PaymentRow>({
    columns,
    refineCoreProps: {
      resource: "payments",
      meta: {
        select: PAYMENT_SELECT,
      },
      pagination: { pageSize: DEFAULT_PAGE_SIZE, currentPage: pageFromUrl(params) },
      filters: { permanent: filters },
      sorters: { initial: [{ field: "payment_date", order: "desc" }] },
      syncWithLocation: false,
      queryOptions: {
        select: (data) => {
          return { ...data, data: (data.data as unknown as PaymentRecord[]).map((payment) => toPaymentRow(payment, tAdmin)) };
        },
      },
    },
  });

  const { setCurrentPage } = table.refineCore;
  usePageInUrl(table.refineCore.currentPage);
  /** Back to page 1 too: a narrower list can be shorter than this page. */
  const setFilter = useCallback((changes: Record<string, string | null>) => {
    setCurrentPage(1);
    set(changes);
  }, [set, setCurrentPage]);
  const type = (field: { setText: (value: string) => void }) => (value: string) => { setCurrentPage(1); field.setText(value); };
  const visiblePayments = table.reactTable.getRowModel().rows.map((row) => row.original);
  const { isOpen, record: selectedPayment, missing, close, refresh } = useOpenRecord<PaymentRow, PaymentRecord>({
    resource: "payments",
    select: PAYMENT_SELECT,
    toRow: (payment) => toPaymentRow(payment, tAdmin),
    rows: visiblePayments,
    match: moderatorMode ? (identity?.id ? { created_by: identity.id } : null) : undefined,
  });

  const handleDelete = useCallback(() => {
    if (!deletePayment) return;
    warning();
    setIsDeleting(true);
    deleteMutation.mutate(
      { resource: "payments", id: deletePayment.id },
      {
        onSuccess: () => { toast.success(tAdmin("transactions.payments.deleted", { amount: formatNumber(deletePayment.amount), currency: currencyUnit(deletePayment.currency) })); setDeleteDialogOpen(false); setDeletePayment(null); setIsDeleting(false); table.refineCore.tableQuery.refetch(); },
        onError: (error) => { toast.error(tAdmin("common.errorWithMessage", { message: error.message })); setIsDeleting(false); },
      },
    );
  }, [deletePayment, deleteMutation, table.refineCore.tableQuery, tAdmin, warning]);

  const handleCreate = useCallback((data: PaymentFormPayload) => {
    if (!identity?.id) {
      toast.error(tAdmin("common.errorWithMessage", { message: tAdmin("layout.transactions.missingIdentity") }));
      return;
    }
    setIsCreating(true);
    createMutation.mutate(
      {
        resource: "payments",
        values: {
          context_type: data.context_type,
          group_id: data.group_id,
          friendship_id: data.friendship_id,
          from_user: data.from_user,
          to_user: data.to_user,
          amount: data.amount,
          currency: data.currency,
          payment_date: data.payment_date,
          note: data.note || null,
          created_by: identity.id,
        },
      },
      {
        onSuccess: () => { success(); toast.success(tAdmin("transactions.payments.created")); setCreateDialogOpen(false); setIsCreating(false); table.refineCore.tableQuery.refetch(); },
        onError: (error) => { toast.error(tAdmin("common.errorWithMessage", { message: error.message })); setIsCreating(false); },
      },
    );
  }, [createMutation, identity, table.refineCore.tableQuery, success, tAdmin]);

  const handleEdit = useCallback((data: PaymentFormPayload) => {
    if (!editPayment) return;
    setIsUpdating(true);
    updateMutation.mutate(
      {
        resource: "payments",
        id: editPayment.id,
        values: {
          context_type: data.context_type,
          group_id: data.group_id,
          friendship_id: data.friendship_id,
          from_user: data.from_user,
          to_user: data.to_user,
          amount: data.amount,
          currency: data.currency,
          payment_date: data.payment_date,
          note: data.note || null,
        },
      },
      {
        onSuccess: () => { success(); toast.success(tAdmin("transactions.payments.updated")); setEditDialogOpen(false); setEditPayment(null); setIsUpdating(false); table.refineCore.tableQuery.refetch(); refresh(); },
        onError: (error) => { toast.error(tAdmin("common.errorWithMessage", { message: error.message })); setIsUpdating(false); },
      },
    );
  }, [editPayment, refresh, updateMutation, table.refineCore.tableQuery, success, tAdmin]);

  const clearFilters = useCallback(() => {
    tap();
    setFilter({ q: null, person: null, group: null, sender: null, receiver: null, from: null, to: null });
  }, [setFilter, tap]);
  const hasActiveFilters = search.text !== "" || personFilter !== "all" || groupFilter !== "all" || senderFilter !== "all" || receiverFilter !== "all" || from.text !== "" || to.text !== "";
  const isEmptyResult = !table.refineCore.tableQuery.isLoading && table.reactTable.getRowModel().rows.length === 0;

  const profileName = (id: string) => profiles.find((p) => p.id === id)?.full_name ?? "…";
  const pick = (key: string) => (value: string) => { tap(); setFilter({ [key]: value === "all" ? null : value }); };
  const filterChips = [
    ...(personFilter !== "all" ? [{ key: "person", label: `${tAdmin("common.user")}: ${profileName(personFilter)}`, onRemove: () => pick("person")("all") }] : []),
    ...(groupFilter !== "all" ? [{ key: "group", label: tAdmin("transactions.filterChips.group", { value: groups.find((g) => g.id === groupFilter)?.name ?? "…" }), onRemove: () => pick("group")("all") }] : []),
    ...(senderFilter !== "all" ? [{ key: "sender", label: tAdmin("transactions.filterChips.sender", { value: profileName(senderFilter) }), onRemove: () => pick("sender")("all") }] : []),
    ...(receiverFilter !== "all" ? [{ key: "receiver", label: tAdmin("transactions.filterChips.receiver", { value: profileName(receiverFilter) }), onRemove: () => pick("receiver")("all") }] : []),
    ...(from.text !== "" ? [{ key: "dateFrom", label: tAdmin("transactions.filterChips.dateFrom", { value: from.text }), onRemove: () => type(from)("") }] : []),
    ...(to.text !== "" ? [{ key: "dateTo", label: tAdmin("transactions.filterChips.dateTo", { value: to.text }), onRemove: () => type(to)("") }] : []),
  ];

  const profileOptions = [{ value: "all", label: tAdmin("common.all") }, ...profiles.map((p) => ({ value: p.id, label: p.full_name ?? tAdmin("common.unknown") }))];
  const filterFields: FilterField[] = [
    { kind: "date", key: "dateFrom", label: tAdmin("common.fromDate"), value: from.text, onChange: type(from) },
    { kind: "date", key: "dateTo", label: tAdmin("common.toDate"), value: to.text, onChange: type(to) },
    { kind: "select", key: "sender", label: tAdmin("transactions.payments.sender"), value: senderFilter, onChange: pick("sender"), options: profileOptions },
    { kind: "select", key: "receiver", label: tAdmin("transactions.payments.receiver"), value: receiverFilter, onChange: pick("receiver"), options: profileOptions },
    {
      kind: "select", key: "group", label: tAdmin("common.group"), value: groupFilter, onChange: pick("group"),
      options: [{ value: "all", label: tAdmin("transactions.expenses.allGroups") }, ...groups.map((g) => ({ value: g.id, label: g.name }))],
    },
  ];

  const contextBadgeClass = (contextType: string) => contextType === "group"
    ? "bg-[var(--status-info-bg)] text-[var(--status-info-foreground)] border-[var(--status-info-border)]"
    : "bg-[var(--status-success-bg)] text-[var(--status-success-foreground)] border-[var(--status-success-border)]";

  const master = (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <AdminPageToolbar
        search={search.text}
        onSearchChange={type(search)}
        searchPlaceholder={tAdmin("transactions.payments.searchPlaceholder")}
        filterCount={[personFilter !== "all", groupFilter !== "all", senderFilter !== "all", receiverFilter !== "all", from.text !== "", to.text !== ""].filter(Boolean).length}
        filterOpen={showFilters}
        onFilterOpenChange={setShowFilters}
        filterContent={
          <FilterPopoverForm
            fields={filterFields}
            onClear={clearFilters}
            onDone={() => setShowFilters(false)}
            canClear={hasActiveFilters}
          />
        }
        meta={filterChips.length > 0 ? (
          <AdminFilterChips filters={filterChips} onClearAll={clearFilters} className="shrink-0 flex-nowrap" />
        ) : null}
        actions={
          <Button size="sm" onClick={() => { tap(); setCreateDialogOpen(true); }}>
            <PlusIcon className="mr-2 h-4 w-4" />
            {tAdmin("transactions.payments.create")}
          </Button>
        }
      />
      <AdminFilterChips filters={filterChips} onClearAll={clearFilters} className="lg:hidden" />
      {isEmptyResult && hasActiveFilters ? (
        <Empty className="min-h-[200px] rounded-md border"><EmptyMedia><BrandScene name="search" size="sm" /></EmptyMedia><EmptyHeader><EmptyTitle>{tAdmin("transactions.payments.noResultsTitle")}</EmptyTitle><EmptyDescription>{tAdmin("transactions.payments.noResultsDescription")}</EmptyDescription></EmptyHeader><EmptyContent><Button variant="outline" size="sm" onClick={clearFilters}>{tAdmin("common.clearFilters")}</Button></EmptyContent></Empty>
      ) : (
        <>
          <div className="hidden min-h-0 flex-col gap-2 md:flex">
            <RefineDataGrid
              table={table}
              selectedId={selectedPayment?.id ?? null}
              onRowClick={openDetail}
            />
            {visiblePayments.length > 0 ? <RefineDataGridPager table={table} /> : null}
          </div>
          <div className="space-y-3 md:hidden">
            <AdminMobileCards
              items={visiblePayments}
              getKey={(payment) => payment.id}
              renderItem={(payment) => (
                <AdminMobileCard
                  title={`${payment.from_user_name} → ${payment.to_user_name}`}
                  description={formatDate(payment.payment_date)}
                  leading={<CreditCardIcon className="mt-1 h-5 w-5 text-primary" />}
                  badges={
                    <Badge className={contextBadgeClass(payment.context_type)}>
                      {payment.context_type === "group" ? tAdmin("context.group") : tAdmin("context.friends")}
                    </Badge>
                  }
                  meta={[
                    { label: tAdmin("common.amount"), value: <span className="font-mono tabular-nums">{formatNumber(payment.amount)} {currencyUnit(payment.currency)}</span> },
                    { label: tAdmin("transactions.expenses.context"), value: payment.group_name ?? payment.friendship_name ?? tAdmin("context.friends") },
                    { label: tAdmin("transactions.payments.note"), value: payment.note || "—" },
                    { label: tAdmin("layout.transactions.id"), value: <span className="font-mono text-xs">{payment.id.slice(0, 8)}</span> },
                  ]}
                  actions={
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 cursor-pointer" aria-label={tAdmin("common.actions")}><MoreHorizontalIcon className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openDetail(payment)}>{tAdmin("common.details")}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { tap(); setEditPayment(payment); setEditDialogOpen(true); }}><PencilIcon className="mr-2 h-4 w-4" />{tAdmin("common.edit")}</DropdownMenuItem>
                        {!moderatorMode ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => { warning(); setDeletePayment(payment); setDeleteDialogOpen(true); }} className="text-destructive">{tAdmin("common.delete")}</DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                  onClick={() => openDetail(payment)}
                  ariaLabel={`${payment.from_user_name} ${payment.to_user_name}`}
                />
              )}
            />
            {visiblePayments.length > 0 && (
              <AdminMobilePagination
                summary={tAdmin("common.pageCount", { page: table.refineCore.currentPage, total: table.refineCore.pageCount })}
                previousLabel={tAdmin("common.previous")}
                nextLabel={tAdmin("common.next")}
                canPrevious={table.refineCore.currentPage > 1}
                canNext={table.refineCore.currentPage < table.refineCore.pageCount}
                onPrevious={() => table.refineCore.setCurrentPage(table.refineCore.currentPage - 1)}
                onNext={() => table.refineCore.setCurrentPage(table.refineCore.currentPage + 1)}
              />
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
        <AdminMasterDetail
          id="tx-payments"
          open={isOpen}
          onOpenChange={(open) => { if (!open) close(); }}
          size="md"
          title={tAdmin("transactions.payments.detailTitle")}
          description={selectedPayment ? formatDate(selectedPayment.payment_date) : undefined}
          footer={selectedPayment ? (
            <PaymentDetailFooter
              canDelete={!moderatorMode}
              onEdit={() => { close(); setEditPayment(selectedPayment); setEditDialogOpen(true); }}
              onDelete={() => { close(); setDeletePayment(selectedPayment); setDeleteDialogOpen(true); }}
            />
          ) : undefined}
          master={master}
          detail={selectedPayment ? <PaymentDetailPanel payment={selectedPayment} /> : <RecordPending missing={missing} />}
        />

      {!moderatorMode ? <DeleteConfirmDialog title={tAdmin("transactions.payments.deleteTitle")} description={tAdmin("transactions.payments.deleteDescription", { amount: formatNumber(deletePayment?.amount ?? 0), currency: deletePayment?.currency ?? "VND", from: deletePayment?.from_user_name ?? "", to: deletePayment?.to_user_name ?? "" })}
        open={deleteDialogOpen} onOpenChange={(o) => { if (!o && !isDeleting) { setDeleteDialogOpen(false); setDeletePayment(null); } }} onConfirm={handleDelete} isDeleting={isDeleting}
      /> : null}
      <CreatePaymentDialog key={createDialogOpen ? "create-payment-open" : "create-payment-closed"} open={createDialogOpen} onOpenChange={setCreateDialogOpen} onSubmit={handleCreate} isCreating={isCreating} />
      <EditPaymentDialog key={editPayment?.id ?? "edit-payment-empty"} payment={editPayment} open={editDialogOpen} onOpenChange={(o) => { if (!o && !isUpdating) { setEditDialogOpen(false); setEditPayment(null); } }} onSubmit={handleEdit} isUpdating={isUpdating} />
    </>
  );
}
