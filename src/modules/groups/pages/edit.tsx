import { BrandScene } from "@/components/brand/brand-scene";
import { useOne, useList, useGo, useGetIdentity } from "@refinedev/core";
import { useInstantUpdate } from "@/hooks/use-instant-mutation";
import { useState, useMemo } from "react";
import { useParams } from "react-router";
import { GroupForm } from "../components/group-form";
import { Group, GroupMember, GroupFormValues } from "../types";
import { Friendship } from "@/modules/friends/types";
import { gooeyToast as toast } from "goey-toast";
import { Button } from "@/components/ui/button";
import { LoadingBeam } from "@/components/ui/loading-beam";
import { PageContainer } from "@/components/ui/page-container";
import { PageContent } from "@/components/ui/page-content";
import { PageHeader } from "@/components/ui/page-header";
import { ArrowLeftIcon } from "@/components/ui/icons";
import type { Profile } from "@/modules/profile/types";
import { useHaptics } from "@/hooks/use-haptics";
import { useTranslation } from "react-i18next";
import { ownFriendshipsFilter } from "@/modules/friends/utils/own-friendships-filter";

export const GroupEdit = () => {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const go = useGo();
  const { data: identity } = useGetIdentity<Profile>();
  const { tap, success } = useHaptics();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { query: groupQuery } = useOne<Group>({
    resource: "groups",
    id: id!,
    meta: { select: "*" },
  });

  // Fetch current group members with profiles
  const { query: membersQuery } = useList<GroupMember>({
    resource: "group_members",
    filters: [{ field: "group_id", operator: "eq", value: id }],
    pagination: { mode: "off" },
    queryOptions: { enabled: !!id },
    meta: { select: "*, profiles!user_id(id, full_name, avatar_url)" },
  });

  // Fetch friends for adding new members
  const { query: friendsQuery } = useList<Friendship>({
    resource: "friendships",
    filters: [
      { field: "status", operator: "eq", value: "accepted" },
      ownFriendshipsFilter(identity?.id),
    ],
    meta: {
      select: "*, user_a_profile:profiles!user_a(id, full_name, avatar_url), user_b_profile:profiles!user_b(id, full_name, avatar_url)",
    },
    pagination: { mode: "off" },
    queryOptions: { enabled: !!identity?.id },
  });

  const updateMutation = useInstantUpdate();
  const { data, isLoading: isLoadingGroup } = groupQuery;
  const group = data?.data;

  // Build current members list from group_members query
  const currentMembers = useMemo(() => {
    if (!membersQuery.data?.data) return [];
    return membersQuery.data.data.map((m: any) => ({
      id: m.user_id,
      full_name: m.profiles?.full_name || "Unknown",
      avatar_url: m.profiles?.avatar_url || null,
      role: m.role as "admin" | "member",
    }));
  }, [membersQuery.data]);

  // Build available members: friends + current members (deduplicated)
  const availableMembers = useMemo(() => {
    if (!identity?.id) return currentMembers;

    const memberMap = new Map<string, { id: string; full_name: string; avatar_url: string | null }>();

    // Add current group members first
    for (const m of currentMembers) {
      if (m.id !== identity.id) {
        memberMap.set(m.id, m);
      }
    }

    // Add friends
    if (friendsQuery.data?.data) {
      for (const friendship of friendsQuery.data.data as any[]) {
        const isUserA = friendship.user_a === identity.id;
        const friendProfile = isUserA ? friendship.user_b_profile : friendship.user_a_profile;
        const friendId = isUserA ? friendship.user_b : friendship.user_a;

        if (friendId !== identity.id && !memberMap.has(friendId)) {
          memberMap.set(friendId, {
            id: friendId,
            full_name: friendProfile?.full_name || "Friend",
            avatar_url: friendProfile?.avatar_url || null,
          });
        }
      }
    }

    return Array.from(memberMap.values());
  }, [identity, currentMembers, friendsQuery.data]);

  // Current member IDs (excluding current user who is auto-added)
  const currentMemberIds = useMemo(() => {
    if (!identity?.id) return [];
    return currentMembers.reduce<typeof currentMembers[number]["id"][]>((acc, m) => {
      if (m.id !== identity.id) acc.push(m.id);
      return acc;
    }, []);
  }, [currentMembers, identity]);

  const handleSubmit = (values: GroupFormValues) => {
    if (!group?.id) {
      toast.error(t("groups.form.notFound"));
      return;
    }

    setIsSubmitting(true);
    const { member_ids, ...groupData } = values;
    updateMutation.mutate(
      {
        resource: "groups",
        id: group.id,
        values: groupData,
      },
      {
        onSuccess: () => {
          success();
          toast.success(t("groups.form.updatedToast"));
          go({ to: `/groups/show/${group.id}` });
        },
        onError: (error) => {
          toast.error(t("groups.form.updateFailed", { message: error.message }));
          setIsSubmitting(false);
        },
      }
    );
  };

  if (isLoadingGroup) {
    return (
      <PageContainer padding="none" variant="narrow">
        <PageContent>
          <LoadingBeam text="Đang tải nhóm..." />
        </PageContent>
      </PageContainer>
    );
  }

  if (!group) {
    return (
      <PageContainer padding="none" variant="narrow">
        <PageContent>
          <div className="text-center py-16 space-y-3">
            <BrandScene name="lost" className="mx-auto" />
            <p className="text-lg font-medium text-muted-foreground">{t("groups.form.notFound")}</p>
            <Button variant="outline" onClick={() => { tap(); go({ to: "/groups" }); }}>
              {t("groups.form.back")}
            </Button>
          </div>
        </PageContent>
      </PageContainer>
    );
  }

  return (
    <PageContainer padding="none" variant="narrow">
      <PageContent>
        <div className="flex items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="mt-0.5 h-9 w-9 shrink-0"
            onClick={() => { tap(); go({ to: `/groups/show/${group.id}` }); }}
            aria-label="Back to group"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
          <PageHeader
            className="flex-1"
            title={t("groups.editGroup", "Edit group")}
            description={t("groups.editDescription", "Update {{name}}", { name: group.name })}
          />
        </div>

        <GroupForm
          onSubmit={handleSubmit}
          defaultValues={{
            name: group.name,
            description: group.description || "",
            simplify_debts: group.simplify_debts,
            avatar_url: group.avatar_url || "",
            member_ids: currentMemberIds,
          }}
          isLoading={isSubmitting}
          availableMembers={availableMembers}
          existingMembers={currentMembers}
          currentUserId={identity?.id}
        />
      </PageContent>
    </PageContainer>
  );
};
