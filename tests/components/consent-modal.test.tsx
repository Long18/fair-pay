import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConsentModal } from "@/components/consent/ConsentModal";
import "@/lib/analytics/consent-enforcement";
import { resetConsentUiForTests, useConsent } from "@/hooks/use-consent";
import { readConsentState, resetConsentCacheForTests, writeConsentState } from "@/lib/analytics/consent-gate";

function renderConsentModalUi() {
  return renderHook(() => useConsent());
}

function mountModal() {
  return render(
    <MemoryRouter>
      <ConsentModal />
    </MemoryRouter>,
  );
}

describe("ConsentModal", () => {
  beforeEach(() => {
    localStorage.clear();
    resetConsentCacheForTests();
    resetConsentUiForTests();
  });

  afterEach(() => {
    resetConsentUiForTests();
  });

  it("shows three pre-checked categories while consent is pending", () => {
    const hook = renderConsentModalUi();
    mountModal();

    act(() => hook.result.current.openConsentModal());

    const switches = screen.getAllByRole("switch");
    expect(switches).toHaveLength(3);
    for (const toggle of switches) expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: /close/i })).toBeInTheDocument();
  });

  it("saves the toggled categories on confirm", () => {
    const hook = renderConsentModalUi();
    mountModal();

    act(() => hook.result.current.openConsentModal());

    const [, , marketing] = screen.getAllByRole("switch");
    fireEvent.click(marketing);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(readConsentState()).toMatchObject({
      preferences: "accepted",
      experience: "accepted",
      marketing: "rejected",
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("rejects tracking categories on decline", () => {
    const hook = renderConsentModalUi();
    mountModal();

    act(() => hook.result.current.openConsentModal());
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));

    expect(readConsentState()).toMatchObject({
      preferences: "accepted",
      experience: "rejected",
      marketing: "rejected",
    });
  });

  it("stays hidden once a decision exists until manage cookies is opened", () => {
    writeConsentState({ preferences: true, experience: false, marketing: false });
    const hook = renderConsentModalUi();
    mountModal();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    act(() => hook.result.current.openConsentModal());

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});