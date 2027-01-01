import { createClient } from "@supabase/supabase-js";
import { dataProvider } from "@refinedev/supabase";
import { expect, it } from "vitest";
import { ownFriendshipsFilter } from "./own-friendships-filter";

it("asks Supabase only for friendships the user is part of", async () => {
  const urls: URL[] = [];
  const client = createClient("http://localhost", "key", {
    global: {
      fetch: async (input) => {
        urls.push(new URL(String(input)));
        return new Response("[]", { headers: { "Content-Type": "application/json" } });
      },
    },
  });

  await dataProvider(client).getList({
    resource: "friendships",
    pagination: { mode: "off" },
    filters: [{ field: "status", operator: "eq", value: "accepted" }, ownFriendshipsFilter("me")],
  });

  expect(urls[0].searchParams.get("or")).toBe("(user_a.eq.me,user_b.eq.me)");
  expect(urls[0].searchParams.get("status")).toBe("eq.accepted");
});
