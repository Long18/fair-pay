import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { MousePointer2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-display";
import { cn } from "@/lib/utils";
import { JourneyPlaybackControls } from "../components/journey-canvas/JourneyPlaybackControls";
import { isEstimate, sceneDebts, sceneDepth, type JourneyPerson } from "./flow";
import { SceneView } from "./DebtJourneyScene";
import type { JourneySource } from "./use-debt-journey";
import type { JourneyPlayer } from "./use-journey-player";
import type { JourneyText } from "./use-journey-text";

const SWIPE_PX = 56;
/** Room kept under the marked spot for the name tag. */
const TAG_SPACE = 44;
const TAG_MAX_WIDTH = 176;

/** The screen on its way out must not take the click meant for the one coming in. */
function LiveScene({ hasTag, children }: { hasTag: boolean; children: ReactNode }) {
  const isPresent = useIsPresent();
  return <div data-live={isPresent || undefined} className={cn(!isPresent && "pointer-events-none", hasTag && "pb-9")}>{children}</div>;
}

interface TagSpot {
  x: number;
  y: number;
}

/** Where to hang the tag: just inside the lower edge of the tapped spot, clear of its text. */
function findTagSpot(box: HTMLElement): TagSpot | null {
  const spot = box.querySelector<HTMLElement>("[data-live] [data-hotspot=tapped]");
  if (!spot) return null;
  let left = 0;
  let top = 0;
  // Offsets ignore the slide of the screen coming in, so the tag flies straight to its place
  for (let node: HTMLElement | null = spot; node && node !== box; node = node.offsetParent as HTMLElement | null) {
    left += node.offsetLeft;
    top += node.offsetTop;
  }
  const x = Math.min(left + spot.offsetWidth * 0.36, box.clientWidth - TAG_MAX_WIDTH - 4);
  return { x: Math.max(4, x), y: top + spot.offsetHeight - 5 };
}

/** The person's name and picture on the spot they tapped, like a cursor in a shared document. */
function TapTag({ person, spot }: { person: JourneyPerson; spot: TagSpot | null }) {
  const [last, setLast] = useState(spot);
  if (spot && (spot.x !== last?.x || spot.y !== last?.y)) setLast(spot);
  if (!last) return null;
  return (
    <motion.div
      aria-hidden
      data-slot="tap-tag"
      data-visible={!!spot}
      initial={{ x: last.x, y: last.y, opacity: 0 }}
      animate={{ x: last.x, y: last.y, opacity: spot ? 1 : 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 36, opacity: { duration: 0.15 } }}
      className="pointer-events-none absolute left-0 top-0 z-10 flex items-start"
      style={{ maxWidth: TAG_MAX_WIDTH }}
    >
      <MousePointer2Icon className="size-4 shrink-0 fill-primary text-primary-foreground" strokeWidth={1.5} />
      <span className="-ml-0.5 mt-2.5 flex min-w-0 items-center gap-1.5 rounded-full bg-primary py-0.5 pl-0.5 pr-2.5 text-primary-foreground shadow-md">
        <UserAvatar user={{ full_name: person.name, avatar_url: person.avatar_url }} size="xs" className="text-foreground" />
        <span className="truncate text-xs font-medium">{person.name}</span>
      </span>
    </motion.div>
  );
}

interface PreviewProps {
  player: JourneyPlayer;
  source: JourneySource;
  text: JourneyText;
  className?: string;
}

/** The part of Fairpay this person was looking at, at the picked step. */
export function DebtJourneyPreview({ player, source, text, className }: PreviewProps) {
  const { track, visitId, steps, index, step, scene, isDetour, isSeen, openScene } = player;
  const boxRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const reducedMotion = useReducedMotion();
  const [tagSpot, setTagSpot] = useState<TagSpot | null>(null);

  const personId = track?.person.id ?? "";
  const after = steps[index + 1];
  const tapped = !isDetour && after?.seen ? after.scene : null;
  const debts = useMemo(
    () => (step && scene ? sceneDebts(personId, step, scene, isSeen, source.ledger) : []),
    [personId, step, scene, isSeen, source.ledger],
  );
  const estimated = useMemo(
    () => !!step && isSeen && isEstimate(personId, step, debts, source.ledger),
    [personId, step, isSeen, debts, source.ledger],
  );

  // The same page keeps its key: opening a row changes it in place. Another page slides in from the side it lies on.
  const pageKey = scene && [personId, visitId, scene.view, scene.view === "debt" ? scene.with : scene.view === "expense" ? scene.id : "", scene.failed].join("|");
  const depth = scene ? sceneDepth(scene) : 0;
  const [slide, setSlide] = useState({ depth, direction: 1 });
  if (slide.depth !== depth) setSlide({ depth, direction: depth > slide.depth ? 1 : -1 });
  const direction = slide.depth === depth ? slide.direction : depth > slide.depth ? 1 : -1;

  const placeTag = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const found = findTagSpot(box);
    setTagSpot((current) => (current?.x === found?.x && current?.y === found?.y ? current : found));
  }, []);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    placeTag();
    const found = findTagSpot(box);
    box.scrollTop = found ? Math.max(0, found.y + TAG_SPACE - box.clientHeight) : 0;
  }, [pageKey, index, isDetour, placeTag]);

  // A row that unfolds moves the spots below it
  useEffect(() => {
    const live = boxRef.current?.querySelector("[data-live]");
    if (!live) return;
    const observer = new ResizeObserver(placeTag);
    observer.observe(live);
    return () => observer.disconnect();
  }, [pageKey, placeTag]);

  const handlePointerUp = (event: PointerEvent) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || event.pointerType === "mouse") return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(event.clientY - start.y)) return;
    if (dx < 0) player.next();
    else player.previous();
  };

  if (!track) return null;
  const name = track.person.name ?? "";

  return (
    <section
      aria-label={text.t("preview")}
      data-slot="debt-journey-preview"
      data-scene={scene ? JSON.stringify(scene) : ""}
      data-seen={isSeen}
      className={cn("flex min-w-0 flex-col", className)}
    >
      <div className="flex min-h-10 items-center justify-between gap-3">
        <div className="min-w-0 text-sm" aria-live="polite">
          <p className="truncate font-semibold">{scene && step ? text.sceneTitle(scene, step.at) : text.t("preview")}</p>
          {scene && step ? (
            <p className={cn("flex items-center gap-1.5 text-xs", isSeen ? "text-muted-foreground" : "text-status-warning-foreground")}>
              <span className="truncate">{isSeen ? text.t("seenAt", { name, time: text.time(step.at) }) : text.t("neverSeen", { name })}</span>
              {estimated ? (
                <Badge variant="outline" className="h-4 shrink-0 px-1.5 text-[10px] font-normal" title={text.t("estimateHint")}>
                  {text.t("estimate")}
                </Badge>
              ) : null}
            </p>
          ) : null}
        </div>
        <JourneyPlaybackControls
          activeStepIndex={isDetour ? Math.max(1, index) : index}
          stepCount={steps.length}
          isPlaying={player.isPlaying}
          onTogglePlay={player.togglePlay}
          onPrev={player.previous}
          onNext={player.next}
          className="shrink-0"
        />
      </div>
      <div
        ref={boxRef}
        data-lenis-prevent
        onPointerDown={(event) => { swipeRef.current = { x: event.clientX, y: event.clientY }; }}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { swipeRef.current = null; }}
        className={cn(
          "relative mt-2 grid flex-1 touch-pan-y grid-cols-1 content-start overflow-y-auto overflow-x-hidden rounded-xl border bg-surface-overlay p-3 transition-colors duration-200 [scrollbar-gutter:stable]",
          isSeen || !scene ? "border-border/60" : "border-dashed border-status-warning",
        )}
      >
        {scene && step ? (
          <>
            <AnimatePresence initial={false} custom={direction}>
              <motion.div
                key={pageKey}
                custom={direction}
                variants={{
                  before: (side: number) => ({ opacity: 0, x: reducedMotion ? 0 : 28 * side }),
                  shown: { opacity: 1, x: 0 },
                  after: (side: number) => ({ opacity: 0, x: reducedMotion ? 0 : -20 * side, transition: { duration: 0.09 } }),
                }}
                initial="before"
                animate="shown"
                exit="after"
                transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                className="mx-auto w-full max-w-md [grid-area:1/1]"
              >
                <LiveScene hasTag={!!tapped}>
                  <SceneView scene={scene} debts={debts} personId={personId} at={step.at} go={openScene} tapped={tapped} personName={name} text={text} source={source} />
                </LiveScene>
              </motion.div>
            </AnimatePresence>
            <TapTag key={personId} person={track.person} spot={tagSpot} />
          </>
        ) : (
          <p className="p-2 text-sm text-muted-foreground">{text.t("nothingToShow")}</p>
        )}
      </div>
    </section>
  );
}
