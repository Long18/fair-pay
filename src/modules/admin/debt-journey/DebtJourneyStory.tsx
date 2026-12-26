import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { JourneyPlayer } from "./use-journey-player";
import type { JourneyText } from "./use-journey-text";

const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The person's visits, and the picked one told step by step. */
export function DebtJourneyStory({ player, text }: { player: JourneyPlayer; text: JourneyText }) {
  const { track, visitId, steps, seenCount, index, goTo, pickVisit } = player;
  const listRef = useRef<HTMLOListElement>(null);

  // Keeps the picked step in sight without ever moving the page
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>("[aria-current=step]");
    if (!list || !current) return;
    const top = current.offsetTop;
    const bottom = top + current.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [index, visitId]);

  if (!track) return null;
  const remindedAt = track.person.reminded_at;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {track.visits.length ? (
        <div className="flex min-h-10 shrink-0 gap-2 overflow-x-auto scrollbar-none" role="group" aria-label={text.t("visits")}>
          {track.visits.map((visit) => (
            <button
              key={visit.id}
              type="button"
              aria-pressed={visit.id === visitId}
              onClick={() => pickVisit(visit.id)}
              className={cn(
                "h-9 shrink-0 cursor-pointer rounded-full border px-3 text-xs transition-colors",
                FOCUS_RING,
                visit.id === visitId ? "border-primary bg-primary/10 text-primary" : "border-border bg-card hover:bg-accent/40",
              )}
            >
              {text.when(visit.started_at)}
            </button>
          ))}
        </div>
      ) : (
        <p className="flex min-h-10 shrink-0 items-center text-sm text-muted-foreground">
          {remindedAt ? text.t("noVisitReminded", { when: text.ago(remindedAt) }) : text.t("noVisit")}
        </p>
      )}
      <ol ref={listRef} className="relative mt-2 min-h-0 flex-1 overflow-y-auto" data-lenis-prevent>
        {steps.map((step, position) => {
          const label = text.step(step.label, step.at);
          return (
            <li key={step.id}>
              {position === seenCount ? (
                <p className="px-2 pb-1 pt-3 text-xs text-muted-foreground">{text.t(seenCount ? "stoppedHere" : "wouldSee")}</p>
              ) : null}
              <button
                type="button"
                onClick={() => goTo(position)}
                aria-current={position === index ? "step" : undefined}
                className={cn(
                  "flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                  FOCUS_RING,
                  position === index ? "bg-primary/10" : "hover:bg-accent/30",
                  !step.seen && "text-muted-foreground",
                )}
              >
                <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {step.offset === null ? "" : clock(step.offset)}
                </span>
                <span className={cn("min-w-0 flex-1", step.scene.failed && "text-semantic-negative")}>
                  {position === 0 && step.seen ? text.t(step.scene.view === "home" ? "entered" : "enteredElsewhere", { step: label }) : label}
                </span>
                {step.seconds && step.seconds >= 1 ? (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{text.duration(step.seconds)}</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="shrink-0 px-2 pt-2 text-xs text-muted-foreground max-[899px]:hidden">← → {text.t("keys")}</p>
    </div>
  );
}
