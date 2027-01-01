import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useGetIdentity, type CrudFilters } from "@refinedev/core";
import { useInstantDelete } from "@/hooks/use-instant-mutation";
import { useHaptics } from "@/hooks/use-haptics";
import { useTable } from "@refinedev/react-table";
import { type ColumnDef } from "@tanstack/react-table";
import { gooeyToast as toast } from "goey-toast";
import { supabaseClient } from "@/utility/supabaseClient";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { formatDate } from "@/lib/locale-utils";
import type { Profile } from "@/modules/profile/types";
import { AdminPageToolbar } from "../../components/AdminPageToolbar";
import { AdminFilterChips } from "../../components/AdminFilterChips";
import { AdminTableSkeleton } from "../../components/AdminTableSkeleton";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { useAdminTranslation } from "../../i18n";
import { RecordLink } from "../../components/RecordLink";
import { pageFromUrl, useAdminParams, usePageInUrl, useTypedParam } from "../../hooks/use-admin-params";
import type { FriendshipRow, FriendshipListRecord } from "./types";
import { getErrorMessage, nameContains, peopleListOffset, relationOne, PEOPLE_DEFAULT_PAGE_SIZE, PEOPLE_TOOLBAR_CLASS } from "./utils";
import { DeleteConfirmDialog } from "./delete-confirm-dialog";
import { CreateFriendshipSheet } from "./create-friendship-sheet";
import { EditFriendshipSheet } from "./edit-friendship-sheet";
import { FRIENDSHIP_STATUS } from "./utils";
import { FriendshipStatusBadge } from "./friendship-status-badge";
import { PeopleList } from "./people-list";
import { PeopleTable } from "./people-table";
import { PeoplePagination } from "./people-pagination";

const FRIENDSHIP_SELECT =
  "*, user_a_profile:profiles!friendships_user_a_fkey(full_name, avatar_url), user_b_profile:profiles!friendships_user_b_fkey(full_name, avatar_url)";
/** Extra joins that only carry the name filter, so the shown profiles stay complete. */
const MATCH_SELECT = ", match_a:profiles!friendships_user_a_fkey(id), match_b:profiles!friendships_user_b_fkey(id)";

function toFriendshipRow(f: FriendshipListRecord, unknownLabel: string): FriendshipRow {
  const userA = relationOne(f.user_a_profile);
  const userB = relationOne(f.user_b_profile);
  return {
    id: f.id,
    user_a_id: f.user_a,
    user_a_name: userA?.full_name ?? unknownLabel,
    user_a_avatar: userA?.avatar_url ?? null,
    user_b_id: f.user_b,
    user_b_name: userB?.full_name ?? unknownLabel,
    user_b_avatar: userB?.avatar_url ?? null,
    status: f.status,
    created_at: f.created_at,
  };
}

type FriendshipRowActionHandlers = {
  onAccept: (friendship: FriendshipRow) => void;
  onEdit: (friendship: FriendshipRow) => void;
  onDelete: (friendship: FriendshipRow) => void;
};

function FriendshipRowActions({
  friendship,
  compact = false,
  onAccept,
  onEdit,
  onDelete,
}: FriendshipRowActionHandlers & { friendship: FriendshipRow; compact?: boolean }) {
  const { tAdmin } = useAdminTranslation();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={compact ? "h-8 w-8" : "h-9 w-9 cursor-pointer"}
          aria-label={tAdmin("common.actions")}
        >
          <MoreHorizontalIcon className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {friendship.status === "pending" && (
          <DropdownMenuItem onClick={() => onAccept(friendship)}>{tAdmin("people.acceptFriendship")}</DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => onEdit(friendship)}>
          <PencilIcon className="mr-2 h-4 w-4" />
          {tAdmin("common.edit")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onDelete(friendship)} className="text-destructive">
          {tAdmin("people.deleteFriendship")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FriendshipStatusFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { tAdmin } = useAdminTranslation();

  return (
    <div className="space-y-1.5">
      <Label htmlFor="people-friendship-status-filter" className="text-xs text-muted-foreground">
        {tAdmin("common.status")}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="people-friendship-status-filter" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{tAdmin("layout.people.allStatuses")}</SelectItem>
          {(Object.keys(FRIENDSHIP_STATUS) as Array<keyof typeof FRIENDSHIP_STATUS>).map((status) => (
            <SelectItem key={status} value={status}>
              {tAdmin(FRIENDSHIP_STATUS[status].labelKey)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function FriendshipDeleteDialog({
  friendship,
  open,
  isDeleting,
  onClose,
  onConfirm,
}: {
  friendship: FriendshipRow | null;
  open: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { tAdmin } = useAdminTranslation();

  return (
    <DeleteConfirmDialog
      title={tAdmin("people.deleteFriendshipTitle")}
      description={tAdmin("people.deleteFriendshipDescription", { userA: friendship?.user_a_name ?? "", userB: friendship?.user_b_name ?? "" })}
      open={open}
      onOpenChange={(o) => { if (!o && !isDeleting) onClose(); }}
      onConfirm={onConfirm}
      isDeleting={isDeleting}
    />
  );
}

function FriendshipsMobileList({
  friendships,
  offset,
  ...rowActions
}: FriendshipRowActionHandlers & { friendships: FriendshipRow[]; offset: string }) {
  return (
    <PeopleList
      items={friendships}
      offset={offset}
      getKey={(friendship) => friendship.id}
      leading={(friendship) => (
        <span className="flex -space-x-2">
          {[
            [friendship.user_a_name, friendship.user_a_avatar],
            [friendship.user_b_name, friendship.user_b_avatar],
          ].map(([name, avatar], index) => (
            <Avatar key={index} className="h-7 w-7 ring-2 ring-background">
              <AvatarImage src={avatar ?? undefined} alt={name ?? ""} />
              <AvatarFallback className="text-xs">{name?.[0]?.toUpperCase() ?? "?"}</AvatarFallback>
            </Avatar>
          ))}
        </span>
      )}
      title={(friendship) => <RecordLink kind="user" id={friendship.user_a_id} className="truncate">{friendship.user_a_name}</RecordLink>}
      detail={(friendship) => <RecordLink kind="user" id={friendship.user_b_id} className="text-sm font-medium text-foreground">{friendship.user_b_name}</RecordLink>}
      aside={(friendship) => (
        <>
          <FriendshipStatusBadge status={friendship.status} />
          <span>{formatDate(friendship.created_at)}</span>
        </>
      )}
      actions={(friendship) => <FriendshipRowActions friendship={friendship} {...rowActions} />}
    />
  );
}

export function FriendshipsTab() {
  const { tAdmin } = useAdminTranslation();
  const { tap, warning } = useHaptics();
  const { data: identity } = useGetIdentity<Profile>();
  const deleteMutation = useInstantDelete();

  const { params, set } = useAdminParams();
  const { text: search, setText: setSearch, settled: debouncedSearch } = useTypedParam("q");
  const requestedStatus = params.get("status") ?? "";
  const statusFilter = requestedStatus in FRIENDSHIP_STATUS ? requestedStatus : "all";
  const setStatusFilter = (value: string) => set({ status: value === "all" ? null : value });
  const [filterOpen, setFilterOpen] = useState(false);

  const [deleteFriendship, setDeleteFriendship] = useState<FriendshipRow | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [createFriendshipOpen, setCreateFriendshipOpen] = useState(false);
  const [editFriendship, setEditFriendship] = useState<FriendshipRow | null>(null);

  const filters = useMemo<CrudFilters>(() => {
    const f: CrudFilters = [];
    if (statusFilter !== "all") f.push({ field: "status", operator: "eq", value: statusFilter });
    if (debouncedSearch.trim()) {
      f.push(
        nameContains("match_a.full_name", debouncedSearch),
        nameContains("match_b.full_name", debouncedSearch),
        {
          operator: "or",
          value: [
            { field: "match_a", operator: "nnull", value: null },
            { field: "match_b", operator: "nnull", value: null },
          ],
        },
      );
    }
    return f;
  }, [debouncedSearch, statusFilter]);

  // Columns are needed to build the table, but accepting needs the table's refetch.
  const acceptRef = useRef<(friendship: FriendshipRow) => Promise<void>>(async () => {});
  const rowActions = useMemo<FriendshipRowActionHandlers>(() => ({
    onAccept: (friendship) => { tap(); void acceptRef.current(friendship); },
    onEdit: (friendship) => { tap(); setEditFriendship(friendship); },
    onDelete: (friendship) => { warning(); setDeleteFriendship(friendship); setDeleteDialogOpen(true); },
  }), [tap, warning]);

  const columns = useMemo<ColumnDef<FriendshipRow>[]>(() => [
    {
      id: "user_a", header: tAdmin("people.userA"), accessorKey: "user_a_name", size: 200, enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={row.original.user_a_avatar ?? undefined} alt={row.original.user_a_name} />
            <AvatarFallback className="text-xs">{row.original.user_a_name?.[0]?.toUpperCase() ?? "?"}</AvatarFallback>
          </Avatar>
          <RecordLink kind="user" id={row.original.user_a_id} className="text-sm">{row.original.user_a_name}</RecordLink>
        </div>
      ),
    },
    {
      id: "user_b", header: tAdmin("people.userB"), accessorKey: "user_b_name", size: 200, enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={row.original.user_b_avatar ?? undefined} alt={row.original.user_b_name} />
            <AvatarFallback className="text-xs">{row.original.user_b_name?.[0]?.toUpperCase() ?? "?"}</AvatarFallback>
          </Avatar>
          <RecordLink kind="user" id={row.original.user_b_id} className="text-sm">{row.original.user_b_name}</RecordLink>
        </div>
      ),
    },
    {
      id: "status", header: tAdmin("common.status"), accessorKey: "status", size: 140,
      cell: ({ getValue }) => <FriendshipStatusBadge status={getValue() as keyof typeof FRIENDSHIP_STATUS} />,
    },
    {
      id: "created_at", header: tAdmin("common.createdAt"), accessorKey: "created_at", size: 120,
      cell: ({ getValue }) => formatDate(getValue() as string),
    },
    {
      id: "actions", header: "", size: 50, enableSorting: false,
      cell: ({ row }) => <FriendshipRowActions friendship={row.original} compact {...rowActions} />,
    },
  ], [rowActions, tAdmin]);

  const table = useTable<FriendshipRow>({
    columns,
    initialState: { columnPinning: { right: ["actions"] } },
    refineCoreProps: {
      resource: "friendships",
      meta: { select: debouncedSearch.trim() ? FRIENDSHIP_SELECT + MATCH_SELECT : FRIENDSHIP_SELECT },
      pagination: { pageSize: PEOPLE_DEFAULT_PAGE_SIZE, currentPage: pageFromUrl(params) },
      filters: { permanent: filters },
      sorters: { initial: [{ field: "created_at", order: "desc" }] },
      syncWithLocation: false,
      queryOptions: {
        select: (data) => ({
          ...data,
          data: (data.data as unknown as FriendshipListRecord[]).map((f) => toFriendshipRow(f, tAdmin("common.unknown"))),
        }),
      },
    },
  });

  const handleDelete = useCallback(() => {
    if (!deleteFriendship) return;
    setIsDeleting(true);
    deleteMutation.mutate(
      { resource: "friendships", id: deleteFriendship.id },
      {
        onSuccess: () => { toast.success(tAdmin("people.success.friendshipDeleted", { userA: deleteFriendship.user_a_name, userB: deleteFriendship.user_b_name })); setDeleteDialogOpen(false); setDeleteFriendship(null); setIsDeleting(false); table.refineCore.tableQuery.refetch(); },
        onError: (error) => { toast.error(tAdmin("common.errorWithMessage", { message: error.message })); setIsDeleting(false); },
      },
    );
  }, [deleteFriendship, deleteMutation, table.refineCore.tableQuery, tAdmin]);

  const handleAccept = useCallback(async (friendship: FriendshipRow) => {
    try {
      const { error } = await supabaseClient.rpc("admin_accept_friendship", { p_friendship_id: friendship.id });
      if (error) throw error;
      toast.success(tAdmin("people.success.friendshipAccepted", { userA: friendship.user_a_name, userB: friendship.user_b_name }));
      table.refineCore.tableQuery.refetch();
    } catch (err: unknown) {
      toast.error(tAdmin("common.errorWithMessage", { message: getErrorMessage(err, tAdmin("people.errors.acceptFriendshipFailed")) }));
    }
  }, [table.refineCore.tableQuery, tAdmin]);

  useEffect(() => {
    acceptRef.current = handleAccept;
  }, [handleAccept]);

  // Back to page 1 first: a narrower list can be shorter than this page, and the server rejects a page past the end.
  const { setCurrentPage } = table.refineCore;
  usePageInUrl(table.refineCore.currentPage);
  const changeSearch = (value: string) => { setCurrentPage(1); setSearch(value); };
  const changeStatus = (value: string) => { setCurrentPage(1); setStatusFilter(value); };
  const clearFilters = () => { changeSearch(""); setStatusFilter("all"); };
  const hasStatusFilter = statusFilter !== "all";
  const listOffset = peopleListOffset(hasStatusFilter);
  const hasActiveFilters = search !== "" || hasStatusFilter;
  const isTableLoading = table.refineCore.tableQuery.isLoading;
  const isEmptyResult = !isTableLoading && table.reactTable.getRowModel().rows.length === 0;
  const visibleFriendships = table.reactTable.getRowModel().rows.map((row) => row.original);

  return (
    <>
      <div className="flex min-w-0 flex-col gap-3">
        <AdminPageToolbar
          className={PEOPLE_TOOLBAR_CLASS}
          search={search}
          onSearchChange={changeSearch}
          searchPlaceholder={tAdmin("people.friendshipSearchPlaceholder")}
          filterCount={hasStatusFilter ? 1 : 0}
          filterContent={
            <FriendshipStatusFilter
              value={statusFilter}
              onChange={(value) => { tap(); changeStatus(value); setFilterOpen(false); }}
            />
          }
          filterOpen={filterOpen}
          onFilterOpenChange={setFilterOpen}
          actions={
            <Button size="sm" className="h-10 sm:h-9" onClick={() => { tap(); setCreateFriendshipOpen(true); }}>
              <PlusIcon className="h-4 w-4 sm:mr-1.5" />
              <span className="max-sm:sr-only">{tAdmin("people.createFriendshipSubmit")}</span>
            </Button>
          }
        />
        <AdminFilterChips
          filters={[
            ...(hasStatusFilter
              ? [{ key: "status", label: tAdmin("people.statusFilter", { status: tAdmin(`status.${statusFilter}`) }), onRemove: () => { tap(); changeStatus("all"); } }]
              : []),
          ]}
          onClearAll={() => { tap(); clearFilters(); }}
        />
        {isTableLoading ? (
          <AdminTableSkeleton rows={7} columns={5} />
        ) : isEmptyResult && hasActiveFilters ? (
          <AdminEmptyState
            scene="friends"
            title={tAdmin("people.noFriendshipsTitle")}
            description={tAdmin("people.noFriendshipsDescription")}
            action={{ label: tAdmin("common.clearFilters"), onClick: clearFilters }}
            className="min-h-[200px] py-6"
          />
        ) : (
          <>
            <PeopleTable
              table={table.reactTable}
              offset={listOffset.wide}
              getRowId={(friendship) => friendship.id}
              emptyLabel={tAdmin("common.noData")}
            />
            <FriendshipsMobileList friendships={visibleFriendships} offset={listOffset.phone} {...rowActions} />
          </>
        )}
        {!isTableLoading && visibleFriendships.length > 0 && (
          <PeoplePagination
            page={table.refineCore.currentPage}
            pageCount={table.refineCore.pageCount}
            pageSize={table.refineCore.pageSize}
            total={table.refineCore.tableQuery.data?.total}
            onPageChange={(page) => table.refineCore.setCurrentPage(page)}
            onPageSizeChange={(size) => { table.refineCore.setPageSize(size); table.refineCore.setCurrentPage(1); }}
          />
        )}
      </div>

      <FriendshipDeleteDialog
        friendship={deleteFriendship}
        open={deleteDialogOpen}
        isDeleting={isDeleting}
        onClose={() => { setDeleteDialogOpen(false); setDeleteFriendship(null); }}
        onConfirm={handleDelete}
      />
      <CreateFriendshipSheet
        open={createFriendshipOpen}
        onOpenChange={setCreateFriendshipOpen}
        onCreated={() => table.refineCore.tableQuery.refetch()}
        createdBy={identity?.id ?? ""}
      />
      <EditFriendshipSheet
        key={editFriendship?.id ?? "edit-friendship-empty"}
        friendship={editFriendship}
        open={!!editFriendship}
        onOpenChange={(v) => { if (!v) setEditFriendship(null); }}
        onUpdated={() => table.refineCore.tableQuery.refetch()}
      />
    </>
  );
}
