import { useEffect, useState } from "react";
import { useGo } from "@refinedev/core";
import { useTranslation } from "react-i18next";
import { useHaptics } from "@/hooks/use-haptics";
import { useMediaQuery } from "@/hooks/ui/use-media-query";
import { BubbleFace, RAIL, RailBubble, RailPanel, RailPanelClose, setRailOpen, useRail } from "@/components/ui/floating-rail";
import { journeyTracking } from "@/lib/journey-tracking";
import { cn } from "@/lib/utils";

interface FloatingActionButtonProps {
  disabled?: boolean;
}

const ACTIONS = [
  { picture: "row-add", label: "dashboard.addExpense", hint: "dashboard.quickHints.addExpense", to: "/expenses/create", track: "cta:fab:expenses:create", accent: true },
  { picture: "row-pay", label: "dashboard.settleUp", hint: "dashboard.quickHints.settleUp", to: "/payments/create", track: "cta:fab:payments:create" },
  { picture: "row-group", label: "dashboard.createGroup", hint: "dashboard.quickHints.createGroup", to: "/groups/create", track: "cta:fab:groups:create" },
  { picture: "row-friend", label: "dashboard.inviteFriend", hint: "dashboard.quickHints.inviteFriend", to: "/friends", track: "cta:fab:friends" },
] as const;

/** Home's quick menu: the receipt with a coin, which prints its menu. Phones have the + in the bottom bar instead. */
export function FloatingActionButton({ disabled = false }: FloatingActionButtonProps) {
  const [pressed, setPressed] = useState(false);
  const { open } = useRail();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const isOpen = open === RAIL.quick.id;
  const go = useGo();
  const { t } = useTranslation();
  const { tap } = useHaptics();
  const setOpen = (next: boolean) => setRailOpen(RAIL.quick.id, next);

  useEffect(() => () => setRailOpen(RAIL.quick.id, false), []);

  if (disabled || !isDesktop) return null;

  return (
    <>
      <RailBubble
        {...RAIL.quick}
        label={t("dashboard.quickActions")}
        hasPanel
        staysWithPanel
        onPress={() => {
          tap();
          setPressed(true);
          setOpen(true);
          journeyTracking.trackEvent({
            event_name: "dashboard_fab_clicked",
            event_category: "dashboard",
            page_path: window.location.pathname,
            flow_name: "dashboard",
            step_name: "fab-open",
          });
        }}
        data-onboarding-target="fab-button"
        data-track-id="cta:fab:toggle"
        data-track-event="cta_click"
        data-track-type="button"
        data-track-category="dashboard"
      >
        <BubbleFace who="quick" mood={isOpen ? "happy" : "open"} />
      </RailBubble>
      {pressed ? (
        <RailPanel
          id={RAIL.quick.id}
          open={isOpen}
          onOpenChange={setOpen}
          title={t("dashboard.quickActions")}
          from="print"
          className="brand-teeth-top rounded-none px-2.5 pb-2.5 pt-3 ring-0 md:bottom-[calc(5.25rem+4.5rem)] md:w-[18rem] md:rounded-b-2xl md:rounded-t-none dark:ring-0"
        >
          <div className="mb-1.5 flex items-center justify-between border-b-2 border-dashed border-border pb-1 pl-3">
            <p aria-hidden className="text-[15px] font-bold">{t("dashboard.quickActions")}</p>
            <RailPanelClose label={t("dashboard.closeMenu")} />
          </div>
          <ul className="grid min-h-0 gap-0.5 overflow-y-auto">
            {ACTIONS.map((action) => (
              <li key={action.to}>
                <button
                  type="button"
                  onClick={() => {
                    tap();
                    setOpen(false);
                    go({ to: action.to });
                  }}
                  data-track-id={action.track}
                  data-track-event="cta_click"
                  data-track-type="button"
                  data-track-category="dashboard"
                  className={cn(
                    "group/row flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    "accent" in action ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-muted",
                  )}
                >
                  <img
                    src={`/assets/brand/bubble/${action.picture}.webp`}
                    alt=""
                    width={46}
                    height={46}
                    className="shrink-0 transition-transform duration-200 ease-out group-hover/row:-rotate-6 group-hover/row:scale-110 motion-reduce:transform-none"
                  />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold leading-tight">{t(action.label)}</span>
                    <span className="mt-0.5 block text-[13px] leading-tight text-muted-foreground">{t(action.hint)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </RailPanel>
      ) : null}
    </>
  );
}
