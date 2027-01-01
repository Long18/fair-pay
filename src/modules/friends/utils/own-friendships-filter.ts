import type { CrudFilter } from "@refinedev/core";

/** RLS lets admins read every friendship, so "my friends" queries must say whose they are. */
export const ownFriendshipsFilter = (userId: string | undefined): CrudFilter => ({
  operator: "or",
  value: [
    { field: "user_a", operator: "eq", value: userId },
    { field: "user_b", operator: "eq", value: userId },
  ],
});
