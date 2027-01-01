import { useMemo, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router";
import { useGetIdentity } from "@refinedev/core";
import { useHaptics } from "@/hooks/use-haptics";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  type SortingState,
} from "@tanstack/react-table";
import { supabaseClient } from "@/utility/supabaseClient";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PlusIcon, ActivityIcon, PencilIcon, ReceiptIcon } from "@/components/ui/icons";
import { matchesSearchFields } from "@/lib/search-utils";
import type { Profile } from "@/modules/profile/types";
import type { AdminUserRow } from "../../types";
import { AdminPageToolbar } from "../../components/AdminPageToolbar";
import { AdminFilterChips } from "../../components/AdminFilterChips";
import { AdminTableSkeleton } from "../../components/AdminTableSkeleton";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { AdminMasterDetail } from "../../components/AdminMasterDetail";
import {
  PostCreateConnectionsDialog,
  type PostCreateUserRef,
} from "../../components/PostCreateConnectionsDialog";
import { useAdminTranslation } from "../../i18n";
import { RecordPending } from "../../components/RecordPending";
import { adminPath, journeyPath } from "../../links";
import { useAdminParams, useTypedParam } from "../../hooks/use-admin-params";
import { formatSystemRole, peopleListOffset, HIDDEN_BESIDE_PANE, PEOPLE_DEFAULT_PAGE_SIZE, PEOPLE_TOOLBAR_CLASS } from "./utils";
import { UserDetailPanel } from "./user-detail-dialog";
import { DeleteConfirmDialog } from "./delete-confirm-dialog";
import { MergeUserDialog } from "./merge-user-dialog";
import { CreateUserDialog } from "./create-user-dialog";
import { EditUserDialog } from "./edit-user-dialog";
import { NewRegistrationsPopover } from "./new-registration-card";
import { createUsersTabColumns, NEW_REG_DAYS } from "./users-tab-columns";
import { UsersMobileList } from "./users-mobile-list";
import { useUsersTabActions } from "./use-users-tab-actions";
import type { UsersRowActionHandlers } from "./users-row-actions";
import { PeopleTable } from "./people-table";
import { PeoplePagination } from "./people-pagination";

const SYSTEM_ROLES = ["admin", "moderator", "user"] as const;
type SystemRole = (typeof SYSTEM_ROLES)[number];

/** The open pane shows these, so the narrowed table leaves them out. */
const IN_DETAIL_PANE = new Set(["deactivated_at", "journey_tracking_ignored", "created_at"]);

export function UsersTab() {
  const { tAdmin } = useAdminTranslation();
  const { tap, warning } = useHaptics();
  const { data: identity } = useGetIdentity<Profile>();
  const go = useNavigate();
  const queryClient = useQueryClient();

  const { params, set } = useAdminParams();
  const { text: search, setText: setSearch, settled: debouncedSearch } = useTypedParam("q");
  const roleFilter = SYSTEM_ROLES.find((role) => role === params.get("role")) ?? "all";
  const setRoleFilter = useCallback((role: string) => set({ role: role === "all" ? null : role }), [set]);
  const [filterOpen, setFilterOpen] = useState(false);

  const selectedId = params.get("id");
  const detailOpen = !!selectedId;
  const setDetailOpen = useCallback((open: boolean) => { if (!open) set({ id: null }); }, [set]);

  const [deleteUser, setDeleteUser] = useState<AdminUserRow | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const [accountActionUser, setAccountActionUser] = useState<AdminUserRow | null>(null);
  const [accountActionMode, setAccountActionMode] = useState<"deactivate" | "reactivate" | null>(null);
  const [accountActionDialogOpen, setAccountActionDialogOpen] = useState(false);

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [postCreateUser, setPostCreateUser] = useState<PostCreateUserRef | null>(null);
  const [postCreateOpen, setPostCreateOpen] = useState(false);

  const [editUser, setEditUser] = useState<AdminUserRow | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  const [mergeSourceUser, setMergeSourceUser] = useState<AdminUserRow | null>(null);
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);

  const { data: usersData, isLoading } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: async () => {
      const { data, error } = await supabaseClient.rpc("get_admin_users");
      if (error) throw error;
      return ((data ?? []) as AdminUserRow[]).map((row) => ({
        ...row,
        deactivated_at: row.deactivated_at ?? null,
      }));
    },
    staleTime: 30_000,
  });
  const detailUser = usersData?.find((user) => user.id === selectedId) ?? null;

  const {
    isDeleting,
    isAccountActioning,
    handleAccountAction,
    isCreating,
    isUpdating,
    isMerging,
    isAddingEmail,
    settingPrimaryEmailId,
    removingEmailId,
    handleToggleJourneyTracking,
    handleToggleRole,
    handleDeleteUser,
    handleCreateUser,
    handleMergeUser,
    handleEditUser,
    handleSetPrimaryEmail,
    handleAddEmail,
    handleRemoveEmail,
  } = useUsersTabActions({
    identityId: identity?.id,
    selectedUser: detailUser,
    setDetailOpen,
    editUser,
    setEditUser,
    setEditDialogOpen,
    deleteUser,
    setDeleteUser,
    setDeleteDialogOpen,
    accountActionUser,
    accountActionMode,
    setAccountActionUser,
    setAccountActionMode,
    setAccountActionDialogOpen,
    setCreateDialogOpen,
    setMergeSourceUser,
    setMergeDialogOpen,
    setPostCreateUser,
    setPostCreateOpen,
  });


  const newRegistrations = useMemo(() => {
    if (!usersData) return [];
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - NEW_REG_DAYS);
    return usersData
      .filter((u) => new Date(u.created_at) >= cutoff)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [usersData]);

  const filteredData = useMemo(() => {
    let result = usersData ?? [];
    if (debouncedSearch) {
      result = result.filter((u) =>
        matchesSearchFields(debouncedSearch, u.full_name, u.email),
      );
    }
    if (roleFilter !== "all") {
      result = result.filter((u) => u.role === roleFilter);
    }
    return result;
  }, [usersData, debouncedSearch, roleFilter]);

  const openDetail = useCallback((user: AdminUserRow) => {
    tap();
    set({ id: user.id });
  }, [set, tap]);

  const rowActions = useMemo<UsersRowActionHandlers>(() => ({
    onViewDetail: openDetail,
    onViewJourney: (user) => { tap(); void go(journeyPath(user.id)); },
    onToggleJourneyTracking: (user) => { tap(); void handleToggleJourneyTracking(user); },
    onEdit: (user) => { tap(); setEditUser(user); setEditDialogOpen(true); },
    onMerge: (user) => { warning(); setMergeSourceUser(user); setMergeDialogOpen(true); },
    onDeactivate: (user) => {
      warning();
      setAccountActionUser(user);
      setAccountActionMode("deactivate");
      setAccountActionDialogOpen(true);
    },
    onReactivate: (user) => {
      tap();
      setAccountActionUser(user);
      setAccountActionMode("reactivate");
      setAccountActionDialogOpen(true);
    },
    onDelete: (user) => { warning(); setDeleteUser(user); setDeleteDialogOpen(true); },
  }), [go, handleToggleJourneyTracking, openDetail, tap, warning]);

  const columns = useMemo(
    () => createUsersTabColumns({
      tAdmin,
      identityId: identity?.id,
      ...rowActions,
    }).map((column) => (detailOpen && IN_DETAIL_PANE.has(column.id ?? "") ? { ...column, meta: HIDDEN_BESIDE_PANE } : column)),
    [detailOpen, identity?.id, rowActions, tAdmin],
  );

  const [sorting, setSorting] = useState<SortingState>([{ id: "created_at", desc: true }]);
  const [columnPinning, setColumnPinning] = useState<{ left?: string[]; right?: string[] }>({
    right: ["actions"],
  });

  const reactTable = useReactTable({
    data: filteredData,
    columns,
    state: { sorting, columnPinning },
    onSortingChange: setSorting,
    onColumnPinningChange: setColumnPinning,
    enableColumnPinning: true,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: { pagination: { pageSize: PEOPLE_DEFAULT_PAGE_SIZE } },
  });

  const clearFilters = useCallback(() => { setSearch(""); setRoleFilter("all"); }, [setRoleFilter, setSearch]);
  const hasActiveFilters = search !== "" || roleFilter !== "all";
  const isEmptyResult = !isLoading && reactTable.getRowModel().rows.length === 0;
  const visibleUsers = reactTable.getRowModel().rows.map((row) => row.original);
  const { pageIndex, pageSize } = reactTable.getState().pagination;
  const userLabel = tAdmin("common.user");
  const listOffset = peopleListOffset(roleFilter !== "all");

  const roleFilterContent = (
    <div className="space-y-1.5">
      <Label htmlFor="people-role-filter" className="text-xs text-muted-foreground">
        {tAdmin("common.role")}
      </Label>
      <Select
        value={roleFilter}
        onValueChange={(value) => { tap(); setRoleFilter(value); setFilterOpen(false); }}
      >
        <SelectTrigger id="people-role-filter" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{tAdmin("layout.people.allRoles")}</SelectItem>
          {SYSTEM_ROLES.map((role) => (
            <SelectItem key={role} value={role}>
              {formatSystemRole(role, userLabel)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const master = (
    <div className="flex min-w-0 flex-col gap-3">
      <AdminPageToolbar
        className={PEOPLE_TOOLBAR_CLASS}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={tAdmin("people.userSearchPlaceholder")}
        filterCount={roleFilter !== "all" ? 1 : 0}
        filterContent={roleFilterContent}
        filterOpen={filterOpen}
        onFilterOpenChange={setFilterOpen}
        actions={
          <>
            {!isLoading ? (
              <NewRegistrationsPopover users={newRegistrations} onSelect={openDetail} />
            ) : null}
            <Button size="sm" className="h-10 sm:h-9" onClick={() => { tap(); setCreateDialogOpen(true); }}>
              <PlusIcon className="h-4 w-4 sm:mr-1.5" />
              <span className="max-sm:sr-only">{tAdmin("people.createUserSubmit")}</span>
            </Button>
          </>
        }
      />
      <AdminFilterChips
        filters={[
          ...(roleFilter !== "all"
            ? [{ key: "role", label: tAdmin("people.roleFilter", { role: formatSystemRole(roleFilter as SystemRole, userLabel) }), onRemove: () => { tap(); setRoleFilter("all"); } }]
            : []),
        ]}
        onClearAll={() => { tap(); clearFilters(); }}
      />

      {isLoading ? (
        <AdminTableSkeleton rows={7} columns={6} />
      ) : isEmptyResult && hasActiveFilters ? (
        <AdminEmptyState
          scene="search"
          title={tAdmin("people.noUsersTitle")}
          description={tAdmin("people.noUsersDescription")}
          action={{ label: tAdmin("common.clearFilters"), onClick: clearFilters }}
          className="min-h-[200px] py-6"
        />
      ) : (
        <>
          <PeopleTable
            table={reactTable}
            offset={listOffset.wide}
            getRowId={(user) => user.id}
            emptyLabel={tAdmin("common.noData")}
            selectedId={detailOpen ? detailUser?.id : null}
            onRowClick={openDetail}
          />
          <UsersMobileList
            users={visibleUsers}
            offset={listOffset.phone}
            identityId={identity?.id}
            {...rowActions}
          />
        </>
      )}

      {!isLoading && visibleUsers.length > 0 && (
        <PeoplePagination
          page={pageIndex + 1}
          pageCount={reactTable.getPageCount()}
          pageSize={pageSize}
          total={filteredData.length}
          onPageChange={(page) => reactTable.setPageIndex(page - 1)}
          onPageSizeChange={(size) => reactTable.setPageSize(size)}
        />
      )}
    </div>
  );

  return (
    <>
      <AdminMasterDetail
        id="people-users"
        paneOffset="6rem"
        master={master}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        title={detailUser?.full_name ?? tAdmin("common.details")}
        description={detailUser ? <span translate="no">{detailUser.email}</span> : undefined}
        footer={
          detailUser ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => rowActions.onViewJourney(detailUser)}
              >
                <ActivityIcon className="mr-1.5 h-4 w-4" />
                {tAdmin("people.viewJourney")}
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to={adminPath("/admin/transactions", { tab: "expenses", person: detailUser.id })} onClick={tap}>
                  <ReceiptIcon className="mr-1.5 h-4 w-4" />
                  {tAdmin("transactions.expensesTab")}
                </Link>
              </Button>
              <Button size="sm" onClick={() => rowActions.onEdit(detailUser)}>
                <PencilIcon className="mr-1.5 h-4 w-4" />
                {tAdmin("common.edit")}
              </Button>
            </>
          ) : undefined
        }
        detail={
          detailUser ? (
            <UserDetailPanel
              key={detailUser.id}
              user={detailUser}
              onSetPrimaryEmail={(emailId) => { void handleSetPrimaryEmail(detailUser, emailId); }}
              onAddEmail={(email, makePrimary) => handleAddEmail(detailUser, email, makePrimary)}
              onRemoveEmail={(emailId) => { void handleRemoveEmail(detailUser, emailId); }}
              isAddingEmail={isAddingEmail}
              settingPrimaryEmailId={settingPrimaryEmailId}
              removingEmailId={removingEmailId}
              onToggleJourneyTracking={() => { void handleToggleJourneyTracking(detailUser); }}
              onToggleRole={() => handleToggleRole(detailUser)}
              onMerge={() => { setDetailOpen(false); rowActions.onMerge(detailUser); }}
              onDeactivate={() => rowActions.onDeactivate(detailUser)}
              onReactivate={() => rowActions.onReactivate(detailUser)}
              onDelete={() => { setDetailOpen(false); rowActions.onDelete(detailUser); }}
              isSelf={identity?.id === detailUser.id}
            />
          ) : <RecordPending missing={!isLoading} />
        }
      />
      <DeleteConfirmDialog
        title={
          accountActionMode === "reactivate"
            ? tAdmin("people.reactivateAccountTitle")
            : tAdmin("people.deactivateAccountTitle")
        }
        description={
          accountActionMode === "reactivate"
            ? tAdmin("people.reactivateAccountDescription", {
                name: accountActionUser?.full_name ?? "",
              })
            : tAdmin("people.deactivateAccountDescription", {
                name: accountActionUser?.full_name ?? "",
                email: accountActionUser?.email ?? "",
              })
        }
        open={accountActionDialogOpen}
        onOpenChange={(o) => {
          if (!o && !isAccountActioning) {
            setAccountActionDialogOpen(false);
            setAccountActionUser(null);
            setAccountActionMode(null);
          }
        }}
        onConfirm={handleAccountAction}
        isDeleting={isAccountActioning}
        confirmLabel={
          accountActionMode === "reactivate"
            ? tAdmin("people.reactivateAccount")
            : tAdmin("people.deactivateAccount")
        }
        confirmDestructive={accountActionMode !== "reactivate"}
      />
      <DeleteConfirmDialog
        title={tAdmin("people.deleteUserTitle")}
        description={tAdmin("people.deleteUserDescription", { name: deleteUser?.full_name ?? "", email: deleteUser?.email ?? "" })}
        open={deleteDialogOpen}
        onOpenChange={(o) => { if (!o && !isDeleting) { setDeleteDialogOpen(false); setDeleteUser(null); } }}
        onConfirm={handleDeleteUser}
        isDeleting={isDeleting}
      />
      <CreateUserDialog key={createDialogOpen ? "create-user-open" : "create-user-closed"} open={createDialogOpen} onOpenChange={setCreateDialogOpen} onSubmit={handleCreateUser} isCreating={isCreating} />
      <PostCreateConnectionsDialog
        key={postCreateUser?.id ?? "post-create-empty"}
        open={postCreateOpen}
        onOpenChange={(open) => {
          setPostCreateOpen(open);
          if (!open) setPostCreateUser(null);
        }}
        user={postCreateUser}
        createdBy={identity?.id ?? ""}
        onDone={() => {
          queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
          queryClient.invalidateQueries({ queryKey: ["admin", "friendships"] });
        }}
      />
      <EditUserDialog
        key={editUser?.id ?? "edit-user-empty"}
        user={editUser}
        open={editDialogOpen}
        onOpenChange={(o) => { if (!o && !isUpdating) { setEditDialogOpen(false); setEditUser(null); } }}
        onSubmit={handleEditUser}
        isUpdating={isUpdating}
        isSelf={identity?.id === editUser?.id}
      />
      <MergeUserDialog
        initialSourceUser={mergeSourceUser}
        users={usersData ?? []}
        open={mergeDialogOpen}
        onOpenChange={(open) => {
          if (!open && !isMerging) {
            setMergeDialogOpen(false);
            setMergeSourceUser(null);
          }
        }}
        onConfirm={handleMergeUser}
        isMerging={isMerging}
        identityId={identity?.id}
      />
    </>
  );
}
