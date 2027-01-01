import type { ReactNode } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { UserAvatar, UserGroupStack } from "@/components/user-display";
import { formatDate } from "@/lib/locale-utils";
import type { AdminUserRow } from "../../types";
import { formatSystemRole } from "./utils";
import { UsersRowActions, type UsersRowActionHandlers } from "./users-row-actions";

export const NEW_REG_DAYS = 7;

/** Plain text for the usual state, a badge only for the exceptions worth spotting. */
function Fact({
  usual,
  variant = "outline",
  children,
}: {
  usual: boolean;
  variant?: "default" | "secondary" | "outline";
  children: ReactNode;
}) {
  return usual ? <span className="text-muted-foreground">{children}</span> : <Badge variant={variant}>{children}</Badge>;
}

type CreateUsersTabColumnsParams = UsersRowActionHandlers & {
  tAdmin: (key: string, options?: Record<string, unknown>) => string;
  identityId: string | undefined;
};

export function createUsersTabColumns({
  tAdmin,
  identityId,
  onViewDetail,
  onViewJourney,
  onToggleJourneyTracking,
  onEdit,
  onMerge,
  onDeactivate,
  onReactivate,
  onDelete,
}: CreateUsersTabColumnsParams): ColumnDef<AdminUserRow>[] {
  return [
    {
      id: "avatar", header: "", accessorKey: "avatar_url", size: 50, enableSorting: false,
      cell: ({ row }) => (
        <UserAvatar
          user={{
            full_name: row.original.full_name,
            avatar_url: row.original.avatar_url,
          }}
          size="md"
        />
      ),
    },
    {
      id: "full_name", header: tAdmin("people.fullName"), accessorKey: "full_name", size: 220,
      cell: ({ row }) => (
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate">{row.original.full_name}</span>
          {row.original.deactivated_at ? (
            <Badge variant="outline" className="shrink-0 text-[10px] xl:hidden">
              {tAdmin("people.accountDeactivated")}
            </Badge>
          ) : null}
          <UserGroupStack userId={row.original.id} size="xs" />
        </div>
      ),
    },
    {
      id: "email", header: tAdmin("common.email"), accessorKey: "email", size: 220,
      meta: { className: "hidden lg:table-cell" },
      cell: ({ row }) => {
        const extra = (row.original.emails ?? []).filter((e) => !e.is_primary);
        return (
          <div className="space-y-0.5">
            <p className="truncate text-sm" translate="no">{row.original.email}</p>
            {extra.length > 0 && (
              <p className="text-xs text-muted-foreground/70 truncate" translate="no">
                {tAdmin("layout.people.moreEmails", { count: extra.length })}
              </p>
            )}
          </div>
        );
      },
    },
    {
      id: "role", header: tAdmin("common.role"), accessorFn: (row) => row.role, size: 100,
      cell: ({ row }) => (
        <Fact usual={row.original.role === "user"} variant={row.original.role === "admin" ? "default" : "secondary"}>
          {formatSystemRole(row.original.role, tAdmin("common.user"))}
        </Fact>
      ),
    },
    {
      id: "deactivated_at",
      header: tAdmin("people.accountStatus"),
      accessorFn: (row) => row.deactivated_at,
      size: 120,
      meta: { className: "hidden xl:table-cell" },
      cell: ({ row }) => (
        <Fact usual={!row.original.deactivated_at}>
          {row.original.deactivated_at
            ? tAdmin("people.accountDeactivated")
            : tAdmin("people.accountActive")}
        </Fact>
      ),
    },
    {
      id: "journey_tracking_ignored", header: tAdmin("people.journeyTracking"), accessorFn: (row) => row.journey_tracking_ignored, size: 120,
      meta: { className: "hidden xl:table-cell" },
      cell: ({ row }) => (
        <Fact usual={!row.original.journey_tracking_ignored}>
          {row.original.journey_tracking_ignored ? tAdmin("status.ignored") : tAdmin("status.tracked")}
        </Fact>
      ),
    },
    {
      id: "created_at", header: tAdmin("common.createdAt"), accessorKey: "created_at", size: 160,
      cell: ({ getValue }) => {
        const dateStr = getValue() as string;
        const daysSince = Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
        const isNew = daysSince <= NEW_REG_DAYS;
        return (
          <div className="flex items-center gap-1.5">
            <span>{formatDate(dateStr)}</span>
            {isNew && (
              <Badge
                variant="secondary"
                className={
                  daysSince <= 1
                    ? "bg-[var(--status-success-bg)] text-[var(--status-success-foreground)] text-[10px] leading-none px-1.5 py-0.5"
                    : "bg-[var(--status-info-bg)] text-[var(--status-info-foreground)] text-[10px] leading-none px-1.5 py-0.5"
                }
              >
                {daysSince === 0 ? tAdmin("common.today") : daysSince === 1 ? tAdmin("common.yesterday") : tAdmin("common.recent")}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "actions", header: "", size: 50, enableSorting: false,
      cell: ({ row }) => (
        <UsersRowActions
          user={row.original}
          isSelf={identityId === row.original.id}
          compact
          onViewDetail={onViewDetail}
          onViewJourney={onViewJourney}
          onToggleJourneyTracking={onToggleJourneyTracking}
          onEdit={onEdit}
          onMerge={onMerge}
          onDeactivate={onDeactivate}
          onReactivate={onReactivate}
          onDelete={onDelete}
        />
      ),
    },
  ];
}
