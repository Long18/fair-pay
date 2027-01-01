import { BrandScene } from "@/components/brand/brand-scene";
import { StateGlyph } from "@/components/brand/state-glyph";
import { useMemo, useState, useCallback } from "react";
import { useTable } from "@refinedev/react-table";
import { useGetIdentity, useList, type CrudFilters } from "@refinedev/core";
import type { ColumnDef } from "@tanstack/react-table";
import { gooeyToast as toast } from "goey-toast";

import { supabaseClient } from "@/utility/supabaseClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  MoreHorizontalIcon,
  PlusIcon,
  PencilIcon,
} from "@/components/ui/icons";
import { UserAvatar, UserGroupStack } from "@/components/user-display";
import { AdminPageToolbar } from "@/modules/admin/components/AdminPageToolbar";
import { AdminFilterChips } from "@/modules/admin/components/AdminFilterChips";
import { AdminMasterDetail } from "@/modules/admin/components/AdminMasterDetail";
import { formatDate, formatNumber } from "@/lib/locale-utils";
import { getCategoryMeta } from "@/modules/expenses/lib/categories";
import type { Profile } from "@/modules/profile/types";
import { AdminCreateExpenseDialog } from "../../components/AdminCreateExpenseDialog";
import { AdminEditExpenseDialog } from "../../components/AdminEditExpenseDialog";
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
import { ExpenseDetailFooter, ExpenseDetailPanel } from "./expense-detail-panel";
import { FilterPopoverForm, type FilterField } from "./filter-form";
import { RefineDataGrid, RefineDataGridPager } from "./refine-data-grid";
import { DEFAULT_PAGE_SIZE } from "./grid-config";
import { getErrorMessage } from "./helpers";
import type { ExpenseRecord, ExpenseRow, GroupOption, ProfileOption } from "./types";
import { currencyUnit } from "@/lib/format-utils";
import { useCategoryName } from "@/components/spending/use-category-name";

const EXPENSE_SELECT = "*, profiles!expenses_paid_by_user_id_fkey(full_name, avatar_url), groups(name), expense_splits(is_settled)";

function toExpenseRow(expense: ExpenseRecord, unknownLabel: string): ExpenseRow {
  const splits = expense.expense_splits ?? [];
  return {
    id: expense.id, description: expense.description ?? "", amount: expense.amount ?? 0,
    currency: expense.currency ?? "VND", category: expense.category ?? null,
    expense_date: expense.expense_date,
    context_type: expense.context_type, group_id: expense.group_id,
    group_name: expense.groups?.name ?? null, paid_by_user_id: expense.paid_by_user_id,
    paid_by_name: expense.profiles?.full_name ?? unknownLabel,
    paid_by_avatar: expense.profiles?.avatar_url ?? null,
    is_settled: splits.length > 0 && splits.every((s) => s.is_settled), created_at: expense.created_at,
  };
}

export function ExpensesTab({ moderatorMode }: { moderatorMode: boolean }) {
  const { tAdmin } = useAdminTranslation();
  const { data: identity } = useGetIdentity<Profile>();
  const { params, set } = useAdminParams();
  const search = useTypedParam("q");
  const from = useTypedParam("from");
  const to = useTypedParam("to");
  const min = useTypedParam("min");
  const max = useTypedParam("max");
  const [showFilters, setShowFilters] = useState(false);
  const personFilter = params.get("person") ?? "all";
  const groupFilter = params.get("group") ?? "all";
  const statusFilter = params.get("status") ?? "all";

  const [deleteExpense, setDeleteExpense] = useState<ExpenseRow | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editExpenseId, setEditExpenseId] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const { tap, warning } = useHaptics();

  const { query: groupsQuery } = useList({ resource: "groups", pagination: { pageSize: 200 }, meta: { select: "id, name" } });
  const groups = (groupsQuery.data?.data ?? []) as GroupOption[];
  const { query: profilesQuery } = useList({ resource: "profiles", pagination: { pageSize: 200 }, meta: { select: "id, full_name" } });
  const profiles = (profilesQuery.data?.data ?? []) as ProfileOption[];

  const filters = useMemo<CrudFilters>(() => {
    const f: CrudFilters = [];
    f.push({ field: "is_payment", operator: "eq", value: false });
    if (moderatorMode && identity?.id) f.push({ field: "created_by", operator: "eq", value: identity.id });
    if (search.settled) f.push({ field: "description", operator: "contains", value: search.settled });
    if (personFilter !== "all") f.push({ field: "paid_by_user_id", operator: "eq", value: personFilter });
    if (groupFilter !== "all") f.push({ field: "group_id", operator: "eq", value: groupFilter });
    if (from.settled) f.push({ field: "expense_date", operator: "gte", value: from.settled });
    if (to.settled) f.push({ field: "expense_date", operator: "lte", value: to.settled });
    if (min.settled) f.push({ field: "amount", operator: "gte", value: Number(min.settled) });
    if (max.settled) f.push({ field: "amount", operator: "lte", value: Number(max.settled) });
    return f;
  }, [search.settled, personFilter, groupFilter, from.settled, to.settled, min.settled, max.settled, identity, moderatorMode]);

  const openDetail = useCallback((expense: ExpenseRow) => {
    tap();
    set({ id: expense.id });
  }, [set, tap]);

  const categoryName = useCategoryName();
  const columns = useMemo<ColumnDef<ExpenseRow>[]>(() => [
    { id: "description", header: tAdmin("transactions.expenses.description"), accessorKey: "description", size: 200 },
    {
      id: "category", header: tAdmin("transactions.expenses.category"), accessorKey: "category", size: 120, enableSorting: false,
      cell: ({ row }) => {
        const cat = getCategoryMeta(row.original.category);
        const CatIcon = cat.icon;
        return (
          <div className="flex items-center gap-1.5">
            <span className={`inline-flex items-center justify-center h-5 w-5 rounded ${cat.bgColor}`}>
              <CatIcon size={12} className={cat.color} />
            </span>
            <span className="text-sm">{categoryName(cat.name)}</span>
          </div>
        );
      },
    },
    {
      id: "amount", header: () => <div className="text-right">{tAdmin("common.amount")}</div>, accessorKey: "amount", size: 130,
      cell: ({ row }) => <div className="text-right font-mono tabular-nums">{formatNumber(row.original.amount)}</div>,
    },
    {
      id: "paid_by", header: tAdmin("transactions.expenses.payer"), accessorKey: "paid_by_name", size: 200, enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-2 min-w-0">
          <UserAvatar
            user={{
              full_name: row.original.paid_by_name,
              avatar_url: row.original.paid_by_avatar,
            }}
            size="sm"
          />
          <span className="text-sm truncate">{row.original.paid_by_name}</span>
          <UserGroupStack userId={row.original.paid_by_user_id} size="xs" />
        </div>
      ),
    },
    {
      id: "group", header: tAdmin("transactions.expenses.context"), accessorKey: "group_name", size: 140, enableSorting: false,
      cell: ({ row }) => <span className="text-sm">{row.original.group_name ?? tAdmin("context.friends")}</span>,
    },
    { id: "expense_date", header: tAdmin("transactions.expenses.date"), accessorKey: "expense_date", size: 110, cell: ({ getValue }) => formatDate(getValue() as string) },
    {
      id: "status", header: tAdmin("common.status"), accessorKey: "is_settled", size: 120, enableSorting: false,
      cell: ({ row }) => row.original.is_settled
        ? <Badge variant="outline" className="gap-1 text-muted-foreground"><StateGlyph state="paid" className="text-primary" />{tAdmin("transactions.expenses.settled")}</Badge>
        : <Badge variant="outline" className="gap-1"><StateGlyph state="unpaid" className="text-semantic-negative" />{tAdmin("transactions.expenses.pending")}</Badge>,
    },
    {
      id: "actions", header: "", size: 48, enableSorting: false,
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={tAdmin("common.actions")}><MoreHorizontalIcon className="h-4 w-4" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openDetail(row.original)}>{tAdmin("common.details")}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { tap(); setEditExpenseId(row.original.id); setEditDialogOpen(true); }}><PencilIcon className="mr-2 h-4 w-4" />{tAdmin("common.edit")}</DropdownMenuItem>
            {!moderatorMode ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { warning(); setDeleteExpense(row.original); setDeleteDialogOpen(true); }} className="text-destructive">{tAdmin("common.delete")}</DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ], [categoryName, moderatorMode, openDetail, setDeleteDialogOpen, setDeleteExpense, setEditDialogOpen, setEditExpenseId, tap, tAdmin, warning]);

  const table = useTable<ExpenseRow>({
    columns,
    refineCoreProps: {
      resource: "expenses",
      meta: { select: EXPENSE_SELECT },
      pagination: { pageSize: DEFAULT_PAGE_SIZE, currentPage: pageFromUrl(params) },
      filters: { permanent: filters },
      sorters: { initial: [{ field: "expense_date", order: "desc" }] },
      syncWithLocation: false,
      queryOptions: {
        select: (data) => {
          const transformed = (data.data as ExpenseRecord[]).map((expense) => toExpenseRow(expense, tAdmin("common.unknown")));
          const filtered = statusFilter === "all" ? transformed : statusFilter === "settled" ? transformed.filter((e: ExpenseRow) => e.is_settled) : transformed.filter((e: ExpenseRow) => !e.is_settled);
          return { ...data, data: filtered, total: statusFilter === "all" ? data.total : filtered.length };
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
  const visibleExpenses = table.reactTable.getRowModel().rows.map((row) => row.original);
  const { isOpen, record: selectedExpense, missing, close, refresh } = useOpenRecord<ExpenseRow, ExpenseRecord>({
    resource: "expenses",
    select: EXPENSE_SELECT,
    toRow: (expense) => toExpenseRow(expense, tAdmin("common.unknown")),
    rows: visibleExpenses,
    match: moderatorMode ? (identity?.id ? { created_by: identity.id } : null) : undefined,
  });

  const handleDelete = useCallback(async () => {
    if (!deleteExpense) return;
    warning();
    setIsDeleting(true);
    try {
      const { error } = await supabaseClient.rpc("soft_delete_expense", { p_expense_id: deleteExpense.id });
      if (error) throw error;
      toast.success(tAdmin("transactions.expenses.deleted", { description: deleteExpense.description }));
      setDeleteDialogOpen(false); setDeleteExpense(null); table.refineCore.tableQuery.refetch();
    } catch (err: unknown) { toast.error(tAdmin("common.errorWithMessage", { message: getErrorMessage(err, tAdmin("transactions.expenses.deleteTitle")) })); }
    finally { setIsDeleting(false); }
  }, [deleteExpense, setDeleteDialogOpen, setDeleteExpense, table.refineCore.tableQuery, tAdmin, warning]);

  const refetchList = table.refineCore.tableQuery.refetch;
  const handleRefetch = useCallback(() => {
    void refetchList();
    refresh();
  }, [refetchList, refresh]);

  const clearFilters = useCallback(() => {
    tap();
    setFilter({ q: null, person: null, group: null, status: null, from: null, to: null, min: null, max: null });
  }, [setFilter, tap]);
  const hasActiveFilters = search.text !== "" || personFilter !== "all" || groupFilter !== "all" || statusFilter !== "all" || from.text !== "" || to.text !== "" || min.text !== "" || max.text !== "";
  const isEmptyResult = !table.refineCore.tableQuery.isLoading && table.reactTable.getRowModel().rows.length === 0;

  const statusLabel = (value: string) => value === "settled" ? tAdmin("transactions.expenses.settled") : tAdmin("transactions.expenses.pending");
  const pick = (key: string) => (value: string) => { tap(); setFilter({ [key]: value === "all" ? null : value }); };
  const filterChips = [
    ...(personFilter !== "all" ? [{ key: "person", label: `${tAdmin("transactions.expenses.payer")}: ${profiles.find((p) => p.id === personFilter)?.full_name ?? "…"}`, onRemove: () => pick("person")("all") }] : []),
    ...(groupFilter !== "all" ? [{ key: "group", label: tAdmin("transactions.filterChips.group", { value: groups.find((g) => g.id === groupFilter)?.name ?? "…" }), onRemove: () => pick("group")("all") }] : []),
    ...(statusFilter !== "all" ? [{ key: "status", label: tAdmin("transactions.filterChips.status", { value: statusLabel(statusFilter) }), onRemove: () => pick("status")("all") }] : []),
    ...(from.text !== "" ? [{ key: "dateFrom", label: tAdmin("transactions.filterChips.dateFrom", { value: from.text }), onRemove: () => type(from)("") }] : []),
    ...(to.text !== "" ? [{ key: "dateTo", label: tAdmin("transactions.filterChips.dateTo", { value: to.text }), onRemove: () => type(to)("") }] : []),
    ...(min.text !== "" ? [{ key: "amountMin", label: tAdmin("transactions.filterChips.amountMin", { value: min.text }), onRemove: () => type(min)("") }] : []),
    ...(max.text !== "" ? [{ key: "amountMax", label: tAdmin("transactions.filterChips.amountMax", { value: max.text }), onRemove: () => type(max)("") }] : []),
  ];

  const filterFields: FilterField[] = [
    { kind: "date", key: "dateFrom", label: tAdmin("common.fromDate"), value: from.text, onChange: type(from) },
    { kind: "date", key: "dateTo", label: tAdmin("common.toDate"), value: to.text, onChange: type(to) },
    {
      kind: "select", key: "person", label: tAdmin("transactions.expenses.payer"), value: personFilter, onChange: pick("person"),
      options: [{ value: "all", label: tAdmin("common.all") }, ...profiles.map((p) => ({ value: p.id, label: p.full_name ?? tAdmin("common.unknown") }))],
    },
    {
      kind: "select", key: "group", label: tAdmin("common.group"), value: groupFilter, onChange: pick("group"),
      options: [{ value: "all", label: tAdmin("transactions.expenses.allGroups") }, ...groups.map((g) => ({ value: g.id, label: g.name }))],
    },
    {
      kind: "select", key: "status", label: tAdmin("common.status"), hint: tAdmin("transactions.expenses.localPageFilterHint"), value: statusFilter, onChange: pick("status"),
      options: [{ value: "all", label: tAdmin("common.all") }, { value: "settled", label: statusLabel("settled") }, { value: "pending", label: statusLabel("pending") }],
    },
    { kind: "number", key: "amountMin", label: tAdmin("transactions.expenses.amountFrom"), placeholder: "0", value: min.text, onChange: type(min) },
    { kind: "number", key: "amountMax", label: tAdmin("transactions.expenses.amountTo"), placeholder: "∞", value: max.text, onChange: type(max) },
  ];

  const master = (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <AdminPageToolbar
        search={search.text}
        onSearchChange={type(search)}
        searchPlaceholder={tAdmin("transactions.expenses.searchPlaceholder")}
        filterCount={[personFilter !== "all", groupFilter !== "all", statusFilter !== "all", from.text !== "", to.text !== "", min.text !== "", max.text !== ""].filter(Boolean).length}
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
            {tAdmin("transactions.expenses.create")}
          </Button>
        }
      />
      <AdminFilterChips filters={filterChips} onClearAll={clearFilters} className="lg:hidden" />
      {isEmptyResult && hasActiveFilters ? (
        <Empty className="min-h-[200px] rounded-md border"><EmptyMedia><BrandScene name="search" size="sm" /></EmptyMedia><EmptyHeader><EmptyTitle>{tAdmin("transactions.expenses.noResultsTitle")}</EmptyTitle><EmptyDescription>{tAdmin("transactions.expenses.noResultsDescription")}</EmptyDescription></EmptyHeader><EmptyContent><Button variant="outline" size="sm" onClick={clearFilters}>{tAdmin("common.clearFilters")}</Button></EmptyContent></Empty>
      ) : (
        <>
          <div className="hidden min-h-0 flex-col gap-2 md:flex">
            <RefineDataGrid
              table={table}
              selectedId={selectedExpense?.id ?? null}
              onRowClick={openDetail}
            />
            {visibleExpenses.length > 0 ? <RefineDataGridPager table={table} /> : null}
          </div>
          <div className="space-y-3 md:hidden">
            <AdminMobileCards
              items={visibleExpenses}
              getKey={(expense) => expense.id}
              renderItem={(expense) => {
                const cat = getCategoryMeta(expense.category);
                const CatIcon = cat.icon;
                return (
                  <AdminMobileCard
                    title={expense.description}
                    description={`${expense.paid_by_name} · ${formatDate(expense.expense_date)}`}
                    leading={
                      <span className={`inline-flex h-10 w-10 items-center justify-center rounded-md ${cat.bgColor}`}>
                        <CatIcon size={18} className={cat.color} />
                      </span>
                    }
                    badges={expense.is_settled
                      ? <Badge variant="outline" className="gap-1 text-muted-foreground"><StateGlyph state="paid" className="text-primary" />{tAdmin("transactions.expenses.settled")}</Badge>
                      : <Badge variant="outline" className="gap-1"><StateGlyph state="unpaid" className="text-semantic-negative" />{tAdmin("transactions.expenses.pending")}</Badge>}
                    meta={[
                      { label: tAdmin("common.amount"), value: <span className="font-mono tabular-nums">{formatNumber(expense.amount)} {currencyUnit(expense.currency)}</span> },
                      { label: tAdmin("common.group"), value: expense.group_name ?? tAdmin("context.friends") },
                      { label: tAdmin("transactions.expenses.category"), value: categoryName(cat.name) },
                      { label: tAdmin("layout.transactions.id"), value: <span className="font-mono text-xs">{expense.id.slice(0, 8)}</span> },
                    ]}
                    actions={
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 cursor-pointer" aria-label={tAdmin("common.actions")}><MoreHorizontalIcon className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openDetail(expense)}>{tAdmin("common.details")}</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { tap(); setEditExpenseId(expense.id); setEditDialogOpen(true); }}><PencilIcon className="mr-2 h-4 w-4" />{tAdmin("common.edit")}</DropdownMenuItem>
                          {!moderatorMode ? (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => { warning(); setDeleteExpense(expense); setDeleteDialogOpen(true); }} className="text-destructive">{tAdmin("common.delete")}</DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    }
                    onClick={() => openDetail(expense)}
                    ariaLabel={expense.description}
                  />
                );
              }}
            />
            {visibleExpenses.length > 0 && (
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
          id="tx-expenses"
          open={isOpen}
          onOpenChange={(open) => { if (!open) close(); }}
          title={selectedExpense?.description || tAdmin("common.details")}
          description={selectedExpense ? tAdmin("transactions.expenses.detailDescription", { date: formatDate(selectedExpense.expense_date) }) : undefined}
          footer={selectedExpense ? (
            <ExpenseDetailFooter
              canDelete={!moderatorMode}
              onEdit={() => { close(); setEditExpenseId(selectedExpense.id); setEditDialogOpen(true); }}
              onDelete={() => { close(); setDeleteExpense(selectedExpense); setDeleteDialogOpen(true); }}
            />
          ) : undefined}
          master={master}
          detail={selectedExpense ? (
            <ExpenseDetailPanel
              key={selectedExpense.id}
              expense={selectedExpense}
              open={isOpen}
              onSettlementChange={handleRefetch}
              canManageSplits={!moderatorMode}
            />
          ) : <RecordPending missing={missing} />}
        />

      {!moderatorMode ? <DeleteConfirmDialog title={tAdmin("transactions.expenses.deleteTitle")} description={tAdmin("transactions.expenses.deleteDescription", { description: deleteExpense?.description ?? "", amount: formatNumber(deleteExpense?.amount ?? 0) })}
        open={deleteDialogOpen} onOpenChange={(o) => { if (!o && !isDeleting) { setDeleteDialogOpen(false); setDeleteExpense(null); } }} onConfirm={handleDelete} isDeleting={isDeleting}
      /> : null}
      <AdminCreateExpenseDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} onSuccess={() => { tap(); handleRefetch(); }} />
      <AdminEditExpenseDialog expenseId={editExpenseId} open={editDialogOpen} onOpenChange={(o) => { if (!o) { setEditDialogOpen(false); setEditExpenseId(null); } }} onSuccess={() => { tap(); handleRefetch(); }} />
    </>
  );
}
