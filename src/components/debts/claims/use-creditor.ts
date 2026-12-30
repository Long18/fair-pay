import { useOne } from "@refinedev/core";
import { PUBLIC_PROFILE_COLUMNS } from "@/modules/profile/constants";
import type { Profile } from "@/modules/profile/types";

/** Name and photo for the slip, whichever screen it was opened from. */
export function useCreditor(id: string, knownName?: string) {
  const { query } = useOne<Profile>({ resource: "profiles", id, meta: { select: PUBLIC_PROFILE_COLUMNS } });
  const profile = query.data?.data;
  return { name: knownName || profile?.full_name || "", avatar: profile?.avatar_url ?? null };
}
