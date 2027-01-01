import { useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { ArrowRightIcon, ChevronDownIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/ui/use-media-query";
import { cn } from "@/lib/utils";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { AdminMasterDetail } from "../../components/AdminMasterDetail";
import { TRUSTED_FROM } from "../../debt-journey/use-debt-journey";
import { PanelEmpty } from "../admin-marketing/panel-card";
import { usePrefetchVisitor, useVisitor } from "./api";
import type { InsightKey } from "./copy";
import { placeOf, storySteps, type Detail, type Guest, type StoryStep, type Visit } from "./model";
import { useText } from "./use-text";
import { Workspace } from "./shared";
import { GuestAvatar } from "./visitor-list";

const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Where the time of a visit went, in one line: each block is as wide as the stay was long. */
function TimeBar({ steps }: { steps: StoryStep[] }) {
  const { t, step, duration } = useText();
  const stays = steps.filter(({ seconds }) => seconds >= 1);
  if (stays.length < 2) return null;
  const longest = stays.reduce((most, stay) => (stay.seconds > most.seconds ? stay : most));
  return (
    <div className="space-y-1.5 px-2">
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {stays.map((stay) => (
          <span
            key={stay.event.id}
            title={`${step(stay.event)} · ${duration(stay.seconds)}`}
            className={cn("min-w-1 basis-0", stay === longest ? "bg-primary" : "bg-muted-foreground/25")}
            style={{ flexGrow: stay.seconds }}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("longest", { step: step(longest.event), time: duration(longest.seconds) })}
      </p>
    </div>
  );
}

/** Same look as the steps on the Debt journey page. A step opens to show what was recorded. */
function Steps({ steps }: { steps: StoryStep[] }) {
  const { t, step, duration } = useText();
  if (!steps.length) return <PanelEmpty>{t("noEvents")}</PanelEmpty>;
  return (
    <ol>
      {steps.map(({ event, offset, seconds }, index) => (
        <li key={event.id}>
          <details className="group">
            <summary
              className={cn(
                "flex min-h-10 cursor-pointer list-none items-center gap-3 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted/40 group-open:bg-muted/40 [&::-webkit-details-marker]:hidden",
                FOCUS_RING,
              )}
            >
              <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                {clock(offset)}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 [overflow-wrap:anywhere]",
                  event.event.endsWith("_failed") && "text-semantic-negative",
                )}
              >
                {step(event, index === 0)}
              </span>
              {seconds >= 1 && (
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{duration(seconds)}</span>
              )}
            </summary>
            <pre className="mb-2 ml-14 mt-1 whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">
              {JSON.stringify(event, null, 2)}
            </pre>
          </details>
        </li>
      ))}
    </ol>
  );
}

function Facts({ visit }: { visit: Visit }) {
  const { t, known, language, capital, pageName } = useText();
  const facts: [InsightKey, string | null][] = [
    ["source", known(visit.source)],
    ["medium", visit.utm_medium],
    ["campaign", visit.utm_campaign],
    ["referrer", visit.landing_referrer],
    ["landing", capital(pageName(visit.landing_path))],
    ["place", placeOf(visit)],
    ["network", visit.network_org],
    ["device", visit.device_model || (visit.device_type && known(visit.device_type))],
    ["browser", visit.browser],
    ["os", visit.os],
    ["language", visit.locale && language(visit.locale)],
    ["timezone", visit.timezone],
    ["viewport", visit.viewport],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 px-2 text-xs">
      {facts.map(
        ([key, value]) =>
          value && (
            <div key={key} className="py-1.5">
              <dt className="text-muted-foreground">{t(key)}</dt>
              <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** What an anonymous browser did, one visit at a time. */
function Story({ sessions }: { sessions: Visit[] }) {
  const { t, when, known } = useText();
  const [params, setParams] = useSearchParams();
  const visit = sessions.find((session) => session.id === params.get("visit")) ?? sessions[0];
  const steps = useMemo(() => storySteps(visit), [visit]);
  const pick = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("visit", id);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const about = [
    known(visit.source),
    placeOf(visit),
    visit.device_type && known(visit.device_type),
    visit.browser,
  ].filter(Boolean);
  return (
    <div className="space-y-3">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 scrollbar-none" role="group" aria-label={t("visits")}>
        {sessions.map((session) => (
          <button
            key={session.id}
            type="button"
            aria-pressed={session.id === visit.id}
            onClick={() => pick(session.id)}
            className={cn(
              "h-9 shrink-0 cursor-pointer rounded-full border px-3 text-xs transition-colors",
              FOCUS_RING,
              session.id === visit.id
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-card hover:bg-muted/40",
            )}
          >
            {when(session.started_at)}
          </button>
        ))}
      </div>
      <div key={visit.id} className="space-y-3 animate-in fade-in-0 duration-(--animation-duration-fast)">
        <TimeBar steps={steps} />
        <Steps steps={steps} />
        <details className="group/facts border-t pt-2">
          <summary
            className={cn(
              "flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden",
              FOCUS_RING,
            )}
          >
            <span className="min-w-0 flex-1 truncate">{about.join(" · ")}</span>
            <ChevronDownIcon className="size-4 shrink-0 transition-transform group-open/facts:rotate-180" />
          </summary>
          <Facts visit={visit} />
        </details>
      </div>
    </div>
  );
}

const journeyLink = (person: string, visit?: string) =>
  `/admin/people/journey?${new URLSearchParams(visit ? { person, visit } : { person })}`;

/** The visits of someone with an account. Debt journey replays them, so they are only listed here. */
function AccountVisits({ person, sessions }: { person: string; sessions: Visit[] }) {
  const { t, when, known, capital, pageName } = useText();
  return (
    <ul className="space-y-3">
      {sessions.map((visit) => {
        const names = visit.events.filter((e) => e.event === "page_view").map((e) => pageName(e.path));
        const pages = names.filter((name, i) => name !== names[i - 1]);
        const about = [known(visit.source), placeOf(visit), visit.browser, visit.device_type && known(visit.device_type)];
        const replayable = Date.parse(visit.started_at) >= Date.parse(TRUSTED_FROM);
        const classes = "flex min-h-14 items-center gap-3 rounded-md px-2 py-1.5";
        const content = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">
                {capital(pages.slice(0, 4).join(", ") || pageName(visit.landing_path))}
                {pages.length > 4 && ` +${pages.length - 4}`}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{about.filter(Boolean).join(" · ")}</span>
            </span>
            <span className="shrink-0 text-right text-xs tabular-nums">
              <span className="block">{when(visit.started_at)}</span>
              <span className="block text-muted-foreground">
                {replayable ? t("eventCount", { count: visit.events.length }) : t("beforeJourney")}
              </span>
            </span>
          </>
        );
        return (
          <li key={visit.id}>
            {replayable ? (
              <Link
                to={journeyLink(person, visit.id)}
                className={cn(classes, FOCUS_RING, "transition-colors hover:bg-muted active:bg-muted/70")}
              >
                {content}
              </Link>
            ) : (
              <div className={cn(classes, "text-muted-foreground")}>{content}</div>
            )}
            {replayable && <TimeBar steps={storySteps(visit)} />}
          </li>
        );
      })}
    </ul>
  );
}

function PaneBody({ query }: { query: ReturnType<typeof useVisitor> }) {
  const { t, tAdmin } = useText();
  const detail: Detail | undefined = query.data;
  if (query.isError)
    return (
      <div role="alert">
        <AdminEmptyState
          scene="oops"
          title={t("error")}
          action={{ label: t("refresh"), onClick: () => void query.refetch() }}
        />
      </div>
    );
  if (!detail)
    return (
      <div role="status" className="space-y-3">
        <span className="sr-only">{tAdmin("common.loading")}</span>
        <Skeleton className="h-9 w-40 rounded-full" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-7" />
        ))}
      </div>
    );
  if (!detail.sessions.length)
    return <AdminEmptyState scene="lost" title={t("visitGone")} description={t("visitGoneHelp")} />;
  return detail.profile ? (
    <AccountVisits person={detail.profile.user_id} sessions={detail.sessions} />
  ) : (
    <Story sessions={detail.sessions} />
  );
}

/**
 * The list on the left, the visitor being read on the right (a sheet on smaller screens).
 * `first` opens the newest visitor by itself when there is room, so the pane is never an empty box.
 */
export function VisitorDesk({
  rows,
  first = false,
  live,
  children,
}: {
  rows: Guest[];
  first?: boolean;
  live?: { paused: boolean; event: string | null };
  children: (list: { picked: Guest | undefined; onPick: (row: Guest) => void; onNear: (row: Guest) => void }) => ReactNode;
}) {
  const { t, when, guestName } = useText();
  const [params, setParams] = useSearchParams();
  const [closed, setClosed] = useState(false);
  const hasRoom = useMediaQuery("(min-width: 1280px)");
  const prefetch = usePrefetchVisitor(!!live, live?.event);
  const asked = params.get("visitor") ?? (first && hasRoom && !closed ? rows[0]?.visitor : undefined);
  const picked = asked ? rows.find((row) => row.ids.includes(asked)) : undefined;
  const query = useVisitor(picked?.ids ?? (asked ? [asked] : []), !!live, live?.event, live?.paused);
  const identity = picked ?? query.data;
  const sessions = query.data?.sessions ?? [];

  const open = (visitor: string | null) => {
    const next = new URLSearchParams(params);
    next.delete("visit");
    if (visitor) next.set("visitor", visitor);
    else next.delete("visitor");
    if (!live) next.set("tab", "journeys");
    setClosed(!visitor);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  // Old links opened a page of their own. For an account that page is Debt journey.
  if (params.get("tab") === "journey" && query.data?.profile)
    return <Navigate replace to={journeyLink(query.data.profile.user_id, params.get("visit") ?? undefined)} />;

  const count = sessions.reduce((total, session) => total + session.events.length, 0);
  return (
    <AdminMasterDetail
      id="insights-visitors"
      paneOffset="6rem"
      open={!!asked}
      onOpenChange={(isOpen) => !isOpen && open(null)}
      title={
        identity ? (
          <span className="flex items-center gap-2.5">
            <GuestAvatar identity={identity} />
            <span className="truncate">{guestName(identity)}</span>
          </span>
        ) : (
          t("visitors")
        )
      }
      description={
        sessions.length
          ? `${t("firstSeen")}: ${when(sessions[sessions.length - 1].started_at)} · ${t("visitCount", { count: sessions.length })} · ${t("eventCount", { count })}`
          : undefined
      }
      footer={
        identity?.profile && (
          <Button asChild size="sm">
            <Link to={journeyLink(identity.profile.user_id)}>
              {t("openJourney")}
              <ArrowRightIcon className="size-4" />
            </Link>
          </Button>
        )
      }
      bodyClassName="p-3"
      master={
        <Workspace always>
          {children({ picked, onPick: (row) => open(row.visitor), onNear: (row) => prefetch(row.ids) })}
        </Workspace>
      }
      detail={
        <div key={asked} className="animate-in fade-in-0 duration-(--animation-duration-fast)">
          <PaneBody query={query} />
        </div>
      }
    />
  );
}
