import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { groupVisitors, type Visitor } from "@/modules/admin/pages/admin-insights/model";
import { VisitorList } from "@/modules/admin/pages/admin-insights/visitor-list";

const visitor: Visitor = {
  visitor: "made-up-browser",
  profile: null,
  visits: 1,
  events: 0,
  last_seen: "2026-12-01T00:00:00Z",
  last_event: null,
  last_page: null,
  source: "direct",
  device: null,
  country: null,
  sources: ["direct"],
  devices: [],
  countries: [],
  strip: [],
};

describe("VisitorList", () => {
  it.each([false, true])("shows a visitor whose visits hold no events (live: %s)", (live) => {
    render(
      <VisitorList
        groups={[[null, groupVisitors([visitor])]]}
        picked={undefined}
        live={live}
        now={Date.parse("2027-01-01T00:00:00Z")}
        onPick={vi.fn()}
        onNear={vi.fn()}
      />,
    );
    expect(screen.getByRole("button")).toHaveTextContent("made-up-");
  });
});
