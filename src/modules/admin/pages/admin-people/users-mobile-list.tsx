import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-display";
import { formatDate } from "@/lib/locale-utils";
import type { AdminUserRow } from "../../types";
import { useAdminTranslation } from "../../i18n";
import { PeopleList } from "./people-list";
import { formatSystemRole } from "./utils";
import { UsersRowActions, type UsersRowActionHandlers } from "./users-row-actions";

type UsersMobileListProps = UsersRowActionHandlers & {
  users: AdminUserRow[];
  offset: string;
  identityId: string | undefined;
};

export function UsersMobileList({ users, offset, identityId, ...rowActions }: UsersMobileListProps) {
  const { tAdmin } = useAdminTranslation();

  return (
    <PeopleList
      items={users}
      offset={offset}
      getKey={(user) => user.id}
      leading={(user) => <UserAvatar user={user} size="md" />}
      title={(user) => (
        <>
          <span className="truncate">{user.full_name}</span>
          {user.role !== "user" ? (
            <Badge variant={user.role === "admin" ? "default" : "secondary"} className="shrink-0 px-1.5 py-0 text-[10px]">
              {formatSystemRole(user.role, tAdmin("common.user"))}
            </Badge>
          ) : null}
          {user.deactivated_at ? (
            <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
              {tAdmin("people.accountDeactivated")}
            </Badge>
          ) : null}
        </>
      )}
      detail={(user) => <span translate="no">{user.email}</span>}
      aside={(user) => (
        <>
          <span>{formatDate(user.created_at)}</span>
          {user.journey_tracking_ignored ? <span>{tAdmin("status.ignored")}</span> : null}
        </>
      )}
      actions={(user) => <UsersRowActions user={user} isSelf={identityId === user.id} {...rowActions} />}
      onOpen={rowActions.onViewDetail}
    />
  );
}
