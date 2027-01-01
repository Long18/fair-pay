import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { useGetIdentity } from "@refinedev/core";
import { MotionConfig } from "framer-motion";
import { BellRing, MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-display";
import { useDebtReminder } from "@/hooks/balance/use-debt-reminder";
import type { Profile } from "@/modules/profile/types";
import { RecordLink } from "../components/RecordLink";
import { useAdminParams } from "../hooks/use-admin-params";
import { journeyPath, recordPath } from "../links";
import { useAdminAccess } from "../hooks/use-admin-access";
import { DebtJourneyCanvas } from "../debt-journey/DebtJourneyCanvas";
import { DebtJourneyPreview } from "../debt-journey/DebtJourneyPreview";
import { DebtJourneyStory } from "../debt-journey/DebtJourneyStory";
import { sceneStage, type StageId } from "../debt-journey/flow";
import { toBalances } from "../debt-journey/ledger";
import { UserTrackingSheet } from "../debt-journey/UserTrackingSheet";
import { TRUSTED_FROM, useDebtJourney } from "../debt-journey/use-debt-journey";
import { useJourneyPlayer } from "../debt-journey/use-journey-player";
import { useJourneyText } from "../debt-journey/use-journey-text";

const RANGE_DAYS = { d7: 7, d30: 30, all: null } as const;
type Range = keyof typeof RANGE_DAYS;

const narrowQuery = window.matchMedia("(max-width: 899px)");
const subscribeNarrow = (onChange: () => void) => {
  narrowQuery.addEventListener("change", onChange);
  return () => narrowQuery.removeEventListener("change", onChange);
};
const useIsNarrow = () => useSyncExternalStore(subscribeNarrow, () => narrowQuery.matches);

/** Keys typed into a field or a menu are not meant for the canvas. */
const OWN_KEYS = "input,textarea,select,[contenteditable],[role=menu],[role=listbox],[role=combobox]";

/** Old links and bookmarks named the person in the path. */
export function DebtJourneyRedirect() {
  const { id = "" } = useParams<{ id: string }>();
  return <Navigate replace to={journeyPath(id)} />;
}

export function AdminDebtJourney() {
  const { params, set } = useAdminParams();
  const access = useAdminAccess();
  const navigate = useNavigate();
  // The first page of a visit has nothing to go back to
  const hasPrevious = useLocation().key !== "default";
  const { data: identity } = useGetIdentity<Profile>();
  const { remind, isReminding } = useDebtReminder();
  const [range, setRange] = useState<Range>("all");
  // The URL follows the picked person below. The one asked for first stays in the list.
  const [requestedPerson] = useState(() => params.get("person"));
  const [isSheetOpen, setIsSheetOpen] = useState(!!requestedPerson);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const isNarrow = useIsNarrow();

  const { source, tracks, loadedAt, isLoading, error, refetch } = useDebtJourney(RANGE_DAYS[range], requestedPerson);
  const text = useJourneyText(source);
  const player = useJourneyPlayer(source, tracks, { personId: requestedPerson, visitId: params.get("visit") || null });
  const { track, steps, scene, index, isDetour, isSeen, goTo, next, previous, togglePlay, pickPerson } = player;

  // Keeps the spot, so that Back from a linked page returns to it
  const isPicking = isNarrow && !isSheetOpen;
  const shownPerson = isPicking ? null : track?.person.id;
  const shownVisit = isPicking ? null : player.visitId;
  useEffect(() => {
    if (shownPerson !== undefined) set({ person: shownPerson, visit: shownVisit });
  }, [set, shownPerson, shownVisit]);

  const active: StageId | null = !scene || (track?.stage === "away" && !isDetour && index === 0) ? "away" : sceneStage(scene);
  const reachable = useMemo(() => {
    const stages = new Set<StageId>(steps.map((candidate) => sceneStage(candidate.scene)));
    if (steps[0]?.seen) stages.add("open");
    if (tracks.some((candidate) => candidate.stage === "away")) stages.add("away");
    return stages;
  }, [steps, tracks]);

  const openPerson = useCallback((id: string) => {
    pickPerson(id);
    setIsSheetOpen(true);
  }, [pickPerson]);
  const openStage = useCallback((stage: StageId) => {
    if (stage === "away") {
      const away = track?.stage === "away" ? track : tracks.find((candidate) => candidate.stage === "away");
      if (away) pickPerson(away.person.id);
    } else {
      goTo(Math.max(0, steps.findIndex((candidate) => sceneStage(candidate.scene) === stage)));
    }
    setIsSheetOpen(true);
  }, [goTo, pickPerson, steps, track, tracks]);

  useEffect(() => {
    if (isActivityOpen) return;
    const turn = (by: number) => {
      const position = tracks.findIndex((candidate) => candidate.person.id === track?.person.id);
      const target = tracks[(position + by + tracks.length) % tracks.length];
      if (target) pickPerson(target.person.id);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.metaKey || event.ctrlKey || event.altKey || target.closest(OWN_KEYS)) return;
      if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") previous();
      else if (event.key === "Home") goTo(0);
      else if (event.key === "[") turn(-1);
      else if (event.key === "]") turn(1);
      else if (event.key === " " && !target.closest("button,a,[role=button]")) togglePlay();
      else if (event.key === "Escape" && isDetour) goTo(index);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goTo, index, isActivityOpen, isDetour, next, pickPerson, previous, togglePlay, track, tracks]);

  const debts = useMemo(() => (source && track ? source.ledger.debtsAt(track.person.id, loadedAt) : []), [source, track, loadedAt]);
  const trustedDate = text.fullDate(TRUSTED_FROM);

  const header = (
    <div className="flex items-center gap-2 px-1 pb-2.5">
      <Button asChild variant="ghost" size="icon" className="h-8 w-8 shrink-0">
        <Link
          to={recordPath("user", track?.person.id, access) ?? "/admin/people"}
          onClick={(event) => {
            if (!hasPrevious || event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            void navigate(-1);
          }}
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span className="sr-only">{text.t("back")}</span>
        </Link>
      </Button>
      <div className="min-w-0 flex-1">
        <h1 className="text-sm font-semibold leading-snug">{text.t("title")}</h1>
        <p className="text-xs text-muted-foreground">{text.t("subtitle", { date: trustedDate })}</p>
      </div>
      <Select value={range} onValueChange={(value) => setRange(value as Range)}>
        <SelectTrigger className="h-8 w-auto gap-1 text-xs" aria-label={text.t("range")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {(Object.keys(RANGE_DAYS) as Range[]).map((value) => (
            <SelectItem key={value} value={value}>{text.t(`ranges.${value}`, { date: trustedDate })}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  if (isLoading || error || !source || !track) {
    return (
      <div>
        {header}
        <div className="rounded-lg border border-border bg-background p-4">
          {isLoading ? <Skeleton className="h-[480px] w-full" /> : (
            <div className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
              <p>{text.t(error || !source ? "error" : "empty")}</p>
              {error ? <Button size="sm" variant="outline" onClick={() => void refetch()}>{text.t("retry")}</Button> : null}
            </div>
          )}
        </div>
      </div>
    );
  }

  const expensePath = scene?.view === "expense" ? recordPath("expense", scene.id, access) : null;
  const unpaidCount = debts.filter((debt) => debt.direction === "i_owe" && debt.remaining > 0).length;
  // Reminding goes out in the admin's own name, so only for people who owe the admin
  const owesViewer = !!identity && toBalances(debts).some((balance) => balance.counterparty === identity.id && balance.net < 0);
  const summary = [
    unpaidCount ? text.t("unpaid", { count: unpaidCount }) : text.t("owesNothing"),
    track.lastSeen && text.t("lastIn", { when: text.ago(track.lastSeen) }),
  ].filter(Boolean).join(", ");

  const person = (
    <div className="flex shrink-0 items-center gap-2.5">
      <UserAvatar user={{ full_name: track.person.name, avatar_url: track.person.avatar_url }} size="md" />
      <div className="min-w-0 flex-1">
        {isNarrow ? (
          <>
            <DrawerTitle className="truncate text-sm"><RecordLink kind="user" id={track.person.id}>{track.person.name}</RecordLink></DrawerTitle>
            <DrawerDescription className="truncate text-xs">{summary}</DrawerDescription>
          </>
        ) : (
          <>
            <h2 className="truncate text-sm font-semibold"><RecordLink kind="user" id={track.person.id}>{track.person.name}</RecordLink></h2>
            <p className="truncate text-xs text-muted-foreground">{summary}</p>
          </>
        )}
      </div>
      {owesViewer ? (
        <Button size="sm" variant="outline" disabled={isReminding} onClick={() => void remind(track.person.id, track.person.name ?? "").then(() => refetch())}>
          <BellRing className="mr-1.5 h-3.5 w-3.5" />
          {text.t("remind")}
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={text.t("moreActions")}>
            <MoreHorizontalIcon className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {expensePath ? (
            <DropdownMenuItem asChild>
              <Link to={expensePath}>{text.t("openExpense")}</Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onClick={() => setIsActivityOpen(true)}>{text.t("allActivity")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-w-0 flex-col">
        {header}
        <div className="overflow-hidden rounded-lg border border-border bg-background">
          <DebtJourneyCanvas
            tracks={tracks}
            picked={isPicking ? null : track}
            active={isPicking ? null : active}
            isSeen={isSeen}
            reachable={reachable}
            isVertical={isNarrow}
            text={text}
            onPerson={openPerson}
            onStage={openStage}
          />
          {isNarrow ? null : (
            <div className="grid h-[max(430px,min(620px,calc(100dvh-390px)))] grid-cols-[minmax(0,1fr)_minmax(400px,480px)] gap-5 border-t border-border bg-card/40 p-3">
              <div className="flex min-h-0 min-w-0 flex-col gap-3">
                {person}
                <DebtJourneyStory player={player} text={text} />
              </div>
              <DebtJourneyPreview player={player} source={source} text={text} className="min-h-0" />
            </div>
          )}
        </div>
        {isNarrow ? (
          <Drawer open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <DrawerContent className="!mt-0 h-[92dvh] !max-h-[92dvh] !overflow-hidden">
              <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pb-3 pt-2">
                {person}
                <DebtJourneyPreview player={player} source={source} text={text} className="min-h-0 flex-1" />
                <div className="flex h-[30dvh] min-h-0 shrink-0 flex-col">
                  <DebtJourneyStory player={player} text={text} />
                </div>
              </div>
            </DrawerContent>
          </Drawer>
        ) : null}
        <UserTrackingSheet person={track.person} open={isActivityOpen} onOpenChange={setIsActivityOpen} />
      </div>
    </MotionConfig>
  );
}
