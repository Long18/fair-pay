import { useMemo } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { PanelEmpty } from "../admin-marketing/panel-card";
import { useVisitor } from "./api";
import type { InsightKey } from "./copy";
import { placeOf, storySteps, type Detail, type Visit } from "./model";
import { useText } from "./use-text";
import { ReadState } from "./shared";
import { GuestAvatar } from "./visitor-list";

const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Same look as the steps on the Debt journey page. A step opens to show what was recorded. */
function Steps({ visit }: { visit: Visit }) {
  const { t, step, duration } = useText();
  const steps = useMemo(() => storySteps(visit), [visit]);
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
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{step(event, index === 0)}</span>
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
    <dl className="grid content-start gap-x-4 text-xs max-lg:grid-cols-2 max-lg:border-t max-lg:pt-3 lg:border-l lg:pl-4">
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

function Story({ detail }: { detail: Detail }) {
  const { t, when, guestName } = useText();
  const [params, setParams] = useSearchParams();
  const { sessions } = detail;
  const visit = sessions.find((session) => session.id === params.get("visit")) ?? sessions[0];
  const events = sessions.reduce((count, session) => count + session.events.length, 0);
  const pick = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("visit", id);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  return (
    <Card className="gap-3 p-3 sm:p-4">
      <div className="flex items-center gap-2.5">
        <GuestAvatar identity={detail} />
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">{guestName(detail)}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {t("firstSeen")}: {when(sessions[sessions.length - 1].started_at)} ·{" "}
            {t("visitCount", { count: sessions.length })} · {t("eventCount", { count: events })}
          </p>
        </div>
      </div>
      <div className="flex gap-2 overflow-x-auto scrollbar-none" role="group" aria-label={t("visits")}>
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
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <Steps key={visit.id} visit={visit} />
        <Facts visit={visit} />
      </div>
    </Card>
  );
}

/** One anonymous visitor. An account opens in Debt journey, the only journey page for people. */
export function VisitorPage({ visitor }: { visitor: string }) {
  const { t } = useText();
  const [params] = useSearchParams();
  const query = useVisitor([visitor]);
  const detail = query.data;
  if (detail?.profile) {
    const next = new URLSearchParams({ person: detail.profile.user_id });
    const visit = params.get("visit");
    if (visit) next.set("visit", visit);
    return <Navigate replace to={`/admin/people/journey?${next}`} />;
  }
  const back = new URLSearchParams(params);
  back.delete("visitor");
  back.delete("visit");
  back.set("tab", "journeys");
  return (
    <div className="space-y-3">
      <Button asChild size="sm" variant="ghost" className="-ml-2">
        <Link to={`?${back}`}>
          <ArrowLeftIcon />
          {t("back")}
        </Link>
      </Button>
      {query.isError || !detail ? (
        <ReadState error={query.isError} retry={query.refetch} />
      ) : detail.sessions.length ? (
        <Story detail={detail} />
      ) : (
        <Card>
          <AdminEmptyState scene="lost" title={t("visitGone")} description={t("visitGoneHelp")} />
        </Card>
      )}
    </div>
  );
}
