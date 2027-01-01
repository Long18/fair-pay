import type { KeyboardEvent } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { UserIcon } from "@/components/ui/icons";
import { UserAvatar } from "@/components/user-display";
import { cn } from "@/lib/utils";
import { liveNow, type Guest, type Identity } from "./model";
import { useText } from "./use-text";

type Selection = { checked: Set<string>; toggle: (id: string) => void };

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

function GuestRow({
  row,
  picked,
  selection,
  live,
  now,
  onPick,
  onNear,
}: {
  row: Guest;
  picked: boolean;
  selection?: Selection;
  live?: boolean;
  now: number;
  onPick: (row: Guest) => void;
  onNear: (row: Guest) => void;
}) {
  const { t, when, known, step, capital, pageName, guestName } = useText();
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
  const latest = row.last_event && row.last_page ? step({ event: row.last_event, path: row.last_page }) : t("noEvents");
  return (
    <li
      className={cn(
        "flex items-center transition-colors [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]",
        picked ? "bg-primary/10" : "hover:bg-muted/40",
      )}
    >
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
        data-row
        aria-pressed={picked}
        onClick={() => onPick(row)}
        onPointerEnter={() => onNear(row)}
        onFocus={() => onNear(row)}
        className={cn(
          "flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          selection && "pl-2",
        )}
      >
        <GuestAvatar identity={row} />
        <span className="min-w-0 flex-1 @2xl:w-56 @2xl:flex-none">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block truncate text-xs text-muted-foreground @2xl:hidden">{live ? latest : about}</span>
          <span className="block truncate text-xs text-muted-foreground @max-2xl:hidden">
            {live ? about : row.profile?.email || about}
          </span>
        </span>
        {live && (
          <span className="min-w-0 flex-1 @max-2xl:hidden">
            <span className="block truncate text-sm">{latest}</span>
            <span className="block truncate text-xs text-muted-foreground">{row.last_page && capital(pageName(row.last_page))}</span>
          </span>
        )}
        <span className={cn("min-w-0 flex-1", live ? "@max-4xl:hidden" : "@max-2xl:hidden")}>
          <Strip row={row} live={!!live} now={now} />
        </span>
        <span className="shrink-0 text-right text-xs tabular-nums">
          <span className={cn("block", isNow && "font-medium text-semantic-positive")}>
            {isNow ? t("now") : when(row.last_seen)}
          </span>
          <span className="block text-muted-foreground">
            <span className="@lg:hidden">{t("visitCount", { count: row.visits })}</span>
            <span className="@max-lg:hidden">{count}</span>
          </span>
        </span>
      </button>
    </li>
  );
}

/** Arrow up and down walk through the people, and the story beside the list follows. */
function walk(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-row]"));
  const at = rows.indexOf(event.target as HTMLButtonElement);
  const next = at < 0 ? undefined : rows[at + (event.key === "ArrowDown" ? 1 : -1)];
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

export function VisitorList({
  groups,
  picked,
  now,
  ...row
}: {
  /** One group without a label, or one for each day. */
  groups: [label: string | null, rows: Guest[]][];
  picked: Guest | undefined;
  selection?: Selection;
  live?: boolean;
  now: number;
  onPick: (row: Guest) => void;
  onNear: (row: Guest) => void;
}) {
  return (
    <div className="@container min-h-0 flex-1 overflow-y-auto" data-lenis-prevent onKeyDown={walk}>
      {groups.map(([label, rows]) => (
        <section key={label}>
          {label && (
            <h2 className="sticky top-0 z-10 border-b bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
              {label}
            </h2>
          )}
          <ul className="divide-y border-b">
            {rows.map((guest) => (
              <GuestRow
                key={guest.visitor}
                row={guest}
                picked={guest.visitor === picked?.visitor}
                now={now}
                {...row}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
