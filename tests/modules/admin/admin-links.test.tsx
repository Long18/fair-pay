import { act, render, renderHook, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { getAdminCapabilities } from "@/modules/admin/access";
import { useAdminParams, useTypedParam } from "@/modules/admin/hooks/use-admin-params";
import { useAdminTabParam } from "@/modules/admin/hooks/use-admin-tab-param";
import { journeyPath, recordPath } from "@/modules/admin/links";
import { campaignVisitsPath } from "@/modules/admin/pages/admin-utm/helpers";

const admin = getAdminCapabilities("admin");
const moderator = getAdminCapabilities("moderator");

describe("admin links", () => {
  it("gives each record one address", () => {
    expect(recordPath("user", "u1", admin)).toBe("/admin/people?tab=users&id=u1");
    expect(recordPath("payment", "p1", admin)).toBe("/admin/transactions?tab=payments&id=p1");
  });

  it("gives no link when data is missing or the viewer may not open it", () => {
    for (const id of [null, undefined, ""]) expect(recordPath("user", id, admin)).toBeNull();
    expect(recordPath("user", "u1", moderator)).toBeNull();
    expect(recordPath("group", "g1", moderator)).toBeNull();
    expect(recordPath("expense", "e1", moderator)).toBe("/admin/transactions?tab=expenses&id=e1");
    expect(journeyPath("u1", null)).toBe("/admin/people/journey?person=u1");
  });

  it("opens a campaign in Insights over the nearest range that covers the dates", () => {
    const params = (path: string) => new URLSearchParams(path.split("?")[1]);
    expect(params(campaignVisitsPath("tet", "2026-12-26", "2027-01-01")).get("days")).toBe("7");
    expect(params(campaignVisitsPath("tet", "2026-12-02", "2027-01-01")).get("days")).toBe("90");
    expect(params(campaignVisitsPath("none", "", "")).get("campaign")).toBe("");
  });
});

describe("admin state in the URL", () => {
  beforeEach(() => window.history.replaceState(null, "", "/admin/transactions?tab=expenses&group=g1&id=e1&page=3&q=tra"));

  it("keeps both of two changes made at once", () => {
    const { result } = renderHook(() => useAdminParams(), { wrapper: BrowserRouter });
    act(() => {
      result.current.set({ person: "u1" });
      result.current.set({ id: null });
    });
    expect(window.location.search).toBe("?tab=expenses&group=g1&page=3&q=tra&person=u1");
  });

  it("keeps the filters on another tab, not the open record", () => {
    const { result } = renderHook(() => useAdminTabParam("expenses", ["expenses", "payments"]), { wrapper: BrowserRouter });
    act(() => result.current[1]("payments"));
    expect(window.location.search).toBe("?tab=payments&group=g1");
  });

  it("empties a typed field when its filter is cleared elsewhere", () => {
    function Field() {
      const { text } = useTypedParam("q");
      const { set } = useAdminParams();
      return <button onClick={() => set({ q: null })}>{`[${text}]`}</button>;
    }
    render(<Field />, { wrapper: BrowserRouter });
    act(() => screen.getByText("[tra]").click());
    expect(screen.getByRole("button").textContent).toBe("[]");
  });
});
