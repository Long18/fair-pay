import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useGo, useList, useGetIdentity } from "@refinedev/core";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { UsersIcon, UserPlusIcon, InfoIcon } from "@/components/ui/icons";
import { Group } from "@/modules/groups/types";
import { Friendship } from "@/modules/friends/types";
import { Profile } from "@/modules/profile/types";
import { useHaptics } from "@/hooks/use-haptics";
import { ownFriendshipsFilter } from "@/modules/friends/utils/own-friendships-filter";

interface CreateRecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateRecurringDialog({
  open,
  onOpenChange,
}: CreateRecurringDialogProps) {
  const { t } = useTranslation();
  const go = useGo();
  const { data: identity } = useGetIdentity<Profile>();
  const [selectedContext, setSelectedContext] = useState<string>("");
  const { tap } = useHaptics();

  // Fetch user's groups
  const { query: groupsQuery } = useList<Group>({
    resource: "groups",
    pagination: { mode: "off" },
    filters: [
      { field: "group_members.user_id", operator: "eq", value: identity?.id },
    ],
    meta: {
      select: "id, name, group_members!inner(user_id)",
    },
    queryOptions: {
      enabled: open && !!identity?.id,
    },
  });

  // Fetch user's friendships
  const { query: friendshipsQuery } = useList<Friendship>({
    resource: "friendships",
    filters: [
      {
        field: "status",
        operator: "eq",
        value: "accepted",
      },
      ownFriendshipsFilter(identity?.id),
    ],
    pagination: { mode: "off" },
    meta: {
      select: "id, user_a, user_b, user_a_profile:profiles!user_a(full_name), user_b_profile:profiles!user_b(full_name)",
    },
    queryOptions: {
      enabled: open && !!identity?.id,
    },
  });

  const groups = groupsQuery.data?.data || [];
  const friendships = friendshipsQuery.data?.data || [];
  const isLoading = groupsQuery.isLoading || friendshipsQuery.isLoading;

  const handleContinue = () => {
    if (!selectedContext) return;
    tap();

    const [type, id] = selectedContext.split(":");

    // Navigate to expense creation with recurring context
    if (type === "group") {
      go({ to: `/groups/${id}/expenses/create?recurring=true` });
    } else if (type === "friend") {
      go({ to: `/friends/${id}/expenses/create?recurring=true` });
    }

    onOpenChange(false);
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialog.Header
        title={t('recurring.create.title', 'Create Recurring Expense')}
        description={t(
          'recurring.create.description',
          'Select a group or friend for this recurring expense. You will then create the expense template.'
        )}
      />

      <ResponsiveDialog.Content>
        <div className="space-y-4">
          <Alert>
            <InfoIcon className="h-4 w-4" />
            <AlertDescription className="text-xs">
              {t(
                'recurring.create.info',
                'A recurring expense creates automatic copies of an expense on a regular schedule (weekly, monthly, etc.).'
              )}
            </AlertDescription>
          </Alert>

          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : groups.length === 0 && friendships.length === 0 ? (
            <Alert>
              <AlertDescription>
                {t(
                  'recurring.create.noContext',
                  'You need at least one group or friend to create a recurring expense. Please create a group or add a friend first.'
                )}
              </AlertDescription>
            </Alert>
          ) : (
            <RadioGroup value={selectedContext} onValueChange={(v) => { tap(); setSelectedContext(v); }}>
              <div className="space-y-3">
                {groups.length > 0 && (
                  <>
                    <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                      <UsersIcon className="h-4 w-4" />
                      {t('groups.title', 'Groups')}
                    </div>
                    {groups.map((group) => (
                      <Label
                        key={group.id}
                        htmlFor={`group-${group.id}`}
                        className="flex items-center space-x-2 rounded-lg border p-3 hover:bg-muted cursor-pointer"
                      >
                        <RadioGroupItem value={`group:${group.id}`} id={`group-${group.id}`} />
                        <span className="flex-1">{group.name}</span>
                      </Label>
                    ))}
                  </>
                )}

                {friendships.length > 0 && (
                  <>
                    <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mt-4">
                      <UserPlusIcon className="h-4 w-4" />
                      {t('friends.title', 'Friends')}
                    </div>
                    {friendships.map((friendship: any) => {
                      const friendProfile =
                        friendship.user_a === identity?.id
                          ? friendship.user_b_profile
                          : friendship.user_a_profile;
                      const friendName = friendProfile?.full_name || 'Friend';

                      return (
                        <Label
                          key={friendship.id}
                          htmlFor={`friend-${friendship.id}`}
                          className="flex items-center space-x-2 rounded-lg border p-3 hover:bg-muted cursor-pointer"
                        >
                          <RadioGroupItem value={`friend:${friendship.id}`} id={`friend-${friendship.id}`} />
                          <span className="flex-1">{friendName}</span>
                        </Label>
                      );
                    })}
                  </>
                )}
              </div>
            </RadioGroup>
          )}
        </div>
      </ResponsiveDialog.Content>

      <ResponsiveDialog.Footer>
        <Button variant="outline" onClick={() => { tap(); onOpenChange(false); }}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button
          onClick={handleContinue}
          disabled={!selectedContext || isLoading}
          className="max-sm:w-full"
        >
          {t('common.continue', 'Continue')}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
}
