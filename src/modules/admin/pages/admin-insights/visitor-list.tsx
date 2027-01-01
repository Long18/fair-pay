import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRightIcon, ChevronDownIcon, UserIcon } from "@/components/ui/icons";
import { UserAvatar } from "@/components/user-display";
import { cn } from "@/lib/utils";
import { TRUSTED_FROM } from "../../debt-journey/use-debt-journey";
import { useVisitor } from "./api";
import { liveNow, placeOf, type Guest, type Identity, type Visit } from "./model";
import { useText } from "./use-text";

type Selection = { checked: Set<string>; toggle: (id: string) => void };
type Live = { paused: boolean; event: string | null };

/** Debt journey tells the story of people with an account. Insights only tells the anonymous ones. */
function useJourneyLink() {
  const [params] = useSearchParams();
  return ({ profile, visitor }: Identity, visit?: string) => {
    const next = new URLSearchParams(profile ? { person: profile.user_id } : params);
    if (!profile) {
      next.set("tab", "journey");
      next.set("visitor", visitor);
    }
    if (visit) next.set("visit", visit);
    return `${profile ? "/admin/people/journey" : ""}?${next}`;
  };
}

export function GuestAvatar({ identity }: { identity: Identity }) {
  const { profile } = identity;
  if (profile) return <UserAvatar user={profile} size="md" />;
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <UserIcon className="size-4" />
    </span>
  );
}

/** One dot for each visit, bigger when more happened. The newest one is in the accent colour. */
function Strip({ row, live, now }: { row: Guest; live: boolean; now: number }) {
  const { t, when } = useText();
  const earlier = row.visits - row.strip.length;
  const windowMs = (live ? 1 : 30) * 86_400_000;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="relative h-6 min-w-0 flex-1">
        <span className="absolute inset-x-0 top-1/2 border-t border-dashed" />
        {row.strip.map((dot, i) => {
          const size = Math.min(14, 4 + Math.sqrt(dot.events) * 1.7);
          const position = Math.max(0, Math.min(1, 1 - (now - Date.parse(dot.at)) / windowMs));
          return (
            <span
              key={dot.id}
              title={`${when(dot.at)} · ${t("eventCount", { count: dot.events })}`}
              className={cn(
                "absolute top-1/2 -translate-y-1/2 rounded-full ring-1 ring-card",
                i === row.strip.length - 1 ? "bg-primary" : "bg-muted-foreground/50",
              )}
              style={{ width: size, height: size, left: `calc(${position} * (100% - ${size}px))` }}
            />
          );
        })}
      </span>
      {earlier > 0 && (
        <span className="shrink-0 text-xs text-muted-foreground">{t("earlier", { count: earlier })}</span>
      )}
    </span>
  );
}

function VisitLine({ visit, to }: { visit: Visit; to: string | null }) {
  const { t, when, known, capital, pageName } = useText();
  const names = visit.events.filter((e) => e.event === "page_view").map((e) => pageName(e.path));
  const pages = names.filter((name, i) => name !== names[i - 1]);
  const about = [
    known(visit.source),
    placeOf(visit),
    visit.browser,
    visit.os,
    visit.device_type && known(visit.device_type),
  ].filter(Boolean);
  const content = (
    <>
      <span className="w-28 shrink-0 text-xs tabular-nums">{when(visit.started_at)}</span>
      <span className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full">
        <span className="block truncate text-sm">
          {capital(pages.slice(0, 4).join(", ") || pageName(visit.landing_path))}
          {pages.length > 4 && ` +${pages.length - 4}`}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{about.join(" · ")}</span>
      </span>
      <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">
        {to ? t("eventCount", { count: visit.events.length }) : t("beforeJourney")}
      </span>
    </>
  );
  const classes = "flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md px-2 py-1.5";
  if (!to) return <div className={cn(classes, "text-muted-foreground")}>{content}</div>;
  return (
    <Link
      to={to}
      className={cn(
        classes,
        "outline-none transition-colors hover:bg-muted active:bg-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
      )}
    >
      {content}
    </Link>
  );
}

function Visits({ row, live }: { row: Guest; live?: Live }) {
  const { t } = useText();
  const linkTo = useJourneyLink();
  const query = useVisitor(row.ids, !!live, live?.event, live?.paused);
  let body: ReactNode;
  if (query.isError)
    body = (
      <p role="alert" className="flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground">
        {t(live ? "liveError" : "error")}
        <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
          {t("refresh")}
        </Button>
      </p>
    );
  else if (!query.data)
    body = Array.from({ length: Math.min(row.visits, 3) }, (_, i) => (
      <div key={i} className="flex h-11 items-center px-2">
        <Skeleton className="h-4 w-full" />
      </div>
    ));
  else
    body = query.data.sessions.map((visit) => {
      const replayable = !row.profile || Date.parse(visit.started_at) >= Date.parse(TRUSTED_FROM);
      return <VisitLine key={visit.id} visit={visit} to={replayable ? linkTo(row, visit.id) : null} />;
    });
  return (
    <div className="border-t bg-muted/30 px-1 py-1.5 sm:pl-[3.25rem]">
      <div className="max-h-96 overflow-y-auto" data-lenis-prevent>
        {body}
      </div>
      <Button asChild variant="link" size="sm" className="h-8 px-2 text-xs">
        <Link to={linkTo(row)}>
          {t(row.profile ? "openJourney" : "openVisitor")}
          <ArrowRightIcon className="size-3.5" />
        </Link>
      </Button>
    </div>
  );
}

function GuestRow({
  row,
  selection,
  live,
  now,
}: {
  row: Guest;
  selection?: Selection;
  live?: Live;
  now: number;
}) {
  const { t, when, known, step, capital, pageName, guestName } = useText();
  const [open, setOpen] = useState(false);
  const name = guestName(row);
  const count = `${t("visitCount", { count: row.visits })} · ${t("eventCount", { count: row.events })}`;
  const about = [
    known(row.source),
    row.device && known(row.device),
    row.country,
    row.ids.length > 1 && t("browserCount", { count: row.ids.length }),
  ]
    .filter(Boolean)
    .join(" · ");
  const isNow = live && liveNow(row.last_seen, now);
  return (
    <li>
      <div className="flex items-center transition-colors hover:bg-muted/40">
        {selection && (
          <label className="flex cursor-pointer items-center self-stretch pl-3 pr-1">
            <Checkbox
              checked={selection.checked.has(row.visitor)}
              onCheckedChange={() => selection.toggle(row.visitor)}
              aria-label={name}
            />
          </label>
        )}
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(
            "flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            selection && "pl-2",
          )}
        >
          <GuestAvatar identity={row} />
          <span className="min-w-0 flex-1 md:w-60 md:flex-none">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {live ? (
                <span className="md:hidden">
                  {step({ event: row.last_event, path: row.last_page })}
                </span>
              ) : (
                <span className="md:hidden">{about}</span>
              )}
              <span className="max-md:hidden">{row.profile?.email || <span className={live ? undefined : "lg:hidden"}>{about}</span>}</span>
            </span>
          </span>
          {live ? (
            <span className="min-w-0 flex-1 max-md:hidden">
              <span className="block truncate text-sm">{step({ event: row.last_event, path: row.last_page })}</span>
              <span className="block truncate text-xs text-muted-foreground">{capital(pageName(row.last_page))}</span>
            </span>
          ) : (
            <span className="w-52 shrink-0 truncate text-xs text-muted-foreground max-lg:hidden">
              {about}
            </span>
          )}
          <span className={cn("min-w-0 flex-1 max-md:hidden", live && "max-lg:hidden")}>
            <Strip row={row} live={!!live} now={now} />
          </span>
          <span className="shrink-0 text-right text-xs tabular-nums sm:w-36">
            <span className={cn("block", isNow && "font-medium text-semantic-positive")}>
              {isNow ? t("now") : when(row.last_seen)}
            </span>
            <span className="block text-muted-foreground">
              <span className="sm:hidden">{t("visitCount", { count: row.visits })}</span>
              <span className="max-sm:hidden">{count}</span>
            </span>
          </span>
          <ChevronDownIcon
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          />
        </button>
      </div>
      {open && <Visits row={row} live={live} />}
    </li>
  );
}

export function VisitorList(props: { rows: Guest[]; selection?: Selection; live?: Live; now: number }) {
  const { rows, ...rest } = props;
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <GuestRow key={row.visitor} row={row} {...rest} />
      ))}
    </ul>
  );
}
