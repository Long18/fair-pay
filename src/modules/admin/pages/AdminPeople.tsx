import { Link } from "react-router";
import { useHaptics } from "@/hooks/use-haptics";
import {
  UsersIcon,
  GroupIcon,
  HeartHandshakeIcon,
  MailIcon,
  ActivityIcon,
} from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { useAdminTranslation } from "../i18n";
import { useAdminAccess } from "../hooks/use-admin-access";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTabs, AdminTabsContent } from "../components/AdminTabs";
import { useAdminTabParam } from "../hooks/use-admin-tab-param";
import { ModeratorPeople } from "./ModeratorPeople";
import { UsersTab } from "./admin-people/users-tab";
import { GroupsTab } from "./admin-people/groups-tab";
import { FriendshipsTab } from "./admin-people/friendships-tab";
import { InviteFriendsTab } from "./admin-people/invite-friends-tab";
import { MotionPageShell } from "@/lib/motion";

const PEOPLE_TABS = ["users", "groups", "friendships", "invite"] as const;

export function AdminPeople() {
  const { tap } = useHaptics();
  const { tAdmin } = useAdminTranslation();
  const { isModerator, canViewTracking } = useAdminAccess();
  const [activeTab, setActiveTab] = useAdminTabParam("users", PEOPLE_TABS);

  if (isModerator) {
    return <ModeratorPeople />;
  }

  const handleTabChange = (value: string) => {
    tap();
    setActiveTab(value);
  };

  return (
    <MotionPageShell className="space-y-4">
    <AdminTabs
      value={activeTab}
      onValueChange={handleTabChange}
      header={
        <AdminPageHeader
          className="max-sm:flex-row max-sm:items-center"
          title={tAdmin("people.title")}
          description={tAdmin("people.subtitle")}
          actions={canViewTracking ? (
            <Button asChild size="sm" variant="outline">
              <Link to="/admin/people/journey" onClick={tap}>
                <ActivityIcon className="mr-1.5 h-3.5 w-3.5" />
                {tAdmin("layout.debtJourney.openAll")}
              </Link>
            </Button>
          ) : null}
        />
      }
      items={[
        { value: "users", label: tAdmin("people.usersTab"), icon: UsersIcon },
        { value: "groups", label: tAdmin("people.groupsTab"), icon: GroupIcon },
        { value: "friendships", label: tAdmin("people.friendshipsTab"), icon: HeartHandshakeIcon },
        { value: "invite", label: tAdmin("people.inviteTab"), icon: MailIcon },
      ]}
    >
      <AdminTabsContent value="users">
        <UsersTab />
      </AdminTabsContent>
      <AdminTabsContent value="groups">
        <GroupsTab />
      </AdminTabsContent>
      <AdminTabsContent value="friendships">
        <FriendshipsTab />
      </AdminTabsContent>
      <AdminTabsContent value="invite">
        <InviteFriendsTab />
      </AdminTabsContent>
    </AdminTabs>
    </MotionPageShell>
  );
}
