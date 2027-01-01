import { lazy, Suspense, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshCwIcon } from "@/components/ui/icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { TRUSTED_FROM } from "../../debt-journey/use-debt-journey";
import { RANGES, type Days } from "./model";
import { useText } from "./use-text";

export type RangeProps = { days: Days; onDays: (days: Days) => void };

export function DateRange({ days, onDays }: RangeProps) {
  const { t } = useText();
  return (
    <ToggleGroup
      aria-label={t("range")}
      type="single"
      variant="outline"
      size="sm"
      value={String(days)}
      onValueChange={(v) => v && onDays(Number(v) as Days)}
    >
      {RANGES.map((n) => (
        <ToggleGroupItem key={n} value={String(n)} className="h-8 px-2.5 text-xs">
          {t("days", { count: n })}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function Pick({
  label,
  options,
  value,
  onChange,
  format,
}: {
  label: string;
  options: readonly string[];
  value: string | null;
  onChange: (v: string | null) => void;
  format?: (v: string) => string;
}) {
  const { t } = useText();
  const items = value !== null && !options.includes(value) ? [value, ...options] : options;
  return (
    <Select
      value={value === null ? "all" : "v" + value}
      onValueChange={(v) => onChange(v === "all" ? null : v.slice(1))}
    >
      <SelectTrigger aria-label={label} size="sm" className="w-full min-w-0 text-xs">
        <SelectValue>{value === null ? label : (format?.(value) ?? (value || t("none")))}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-w-[min(24rem,90vw)]">
        <SelectItem value="all">{t("all")}</SelectItem>
        {items.map((item) => (
          <SelectItem key={item} value={"v" + item}>
            {format?.(item) ?? (item || t("none"))}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function Refresh({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const { t } = useText();
  return (
    <Button
      variant="outline"
      size="icon"
      className="size-8 shrink-0"
      disabled={busy}
      onClick={onClick}
      aria-label={t("refresh")}
      title={t("refresh")}
    >
      <RefreshCwIcon className={cn("size-4", busy && "animate-spin motion-reduce:animate-none")} />
    </Button>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

/** Says since when the numbers can be trusted, in place of showing wrong ones. */
export function Cutoff({ of }: { of: "cutoffTraffic" | "cutoffFunnel" | "cutoffRetention" }) {
  const { t, locale } = useText();
  const when = new Date(TRUSTED_FROM).toLocaleString(locale, {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return <p className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground">{t(of, { when })}</p>;
}

/** One screen of work. It ends where the window ends, and only the lists inside it scroll. */
export function Workspace({ always, children }: { always?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-3",
        always && "max-lg:h-[max(24rem,calc(100dvh-var(--admin-nav-h)-9.25rem))]",
        "lg:h-[max(24rem,calc(100dvh-var(--admin-nav-h)-6rem))]",
      )}
    >
      {children}
    </div>
  );
}

export interface Stat {
  key: string;
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  title?: string;
}

/** The numbers of a tab in one strip. With `onPick`, each one is the switch for the chart below it. */
export function Stats({ items, value, onPick }: { items: Stat[]; value?: string; onPick?: (key: string) => void }) {
  const Cell = onPick ? "button" : "div";
  return (
    <div
      className={cn(
        "grid shrink-0 gap-px border-b bg-border",
        items.length === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3",
      )}
    >
      {items.map((item) => (
        <Cell
          key={item.key}
          title={item.title}
          {...(onPick && { type: "button" as const, "aria-pressed": item.key === value, onClick: () => onPick(item.key) })}
          className={cn(
            "relative min-w-0 bg-card px-3 py-2.5 text-left sm:px-4",
            onPick &&
              "cursor-pointer outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:shadow-[inset_0_2px_0_var(--primary)]",
          )}
        >
          <span className="block truncate text-xs text-muted-foreground">{item.label}</span>
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-xl font-semibold tabular-nums tracking-tight">{item.value}</span>
            {item.detail}
          </span>
        </Cell>
      ))}
    </div>
  );
}

/** Lists that answer the same kind of question share one place. */
export function SideTabs({ items, label }: { items: { value: string; label: string; content: ReactNode }[]; label: string }) {
  return (
    <Tabs quick variant="underline" defaultValue={items[0].value} className="min-h-0 min-w-0 flex-1 gap-0">
      <TabsList aria-label={label} className="w-full shrink-0 justify-start overflow-x-auto px-2 scrollbar-none">
        {items.map((item) => (
          <TabsTrigger key={item.value} value={item.value} className="flex-none px-2 text-xs">
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {items.map((item) => (
        <TabsContent key={item.value} value={item.value} className="min-h-0 overflow-y-auto p-2" data-lenis-prevent>
          {item.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** The shape of what is coming, so nothing jumps when it arrives. */
export function ReadState({
  error,
  retry,
  live,
  stats = 0,
}: {
  error: boolean;
  retry: () => void;
  live?: boolean;
  stats?: 3 | 4 | 0;
}) {
  const { t, tAdmin } = useText();
  if (error)
    return (
      <Card role="alert" className="min-h-0 flex-1 justify-center">
        <AdminEmptyState
          scene="oops"
          title={t(live ? "liveError" : "error")}
          action={{ label: t("refresh"), onClick: retry }}
        />
      </Card>
    );
  return (
    <Card role="status" className="min-h-0 flex-1 overflow-hidden">
      <span className="sr-only">{tAdmin("common.loading")}</span>
      {stats > 0 ? (
        <>
          <Stats
            items={Array.from({ length: stats }, (_, i) => ({
              key: String(i),
              label: "\u00a0",
              value: <Skeleton className="my-1 h-5 w-16" />,
            }))}
          />
          <div className="flex min-h-64 flex-1 p-4">
            <Skeleton className="flex-1" />
          </div>
        </>
      ) : (
        <div className="divide-y">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="flex h-14 items-center gap-3 px-3">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="ml-auto h-4 w-20" />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

const Chart = lazy(() => import("./charts").then((module) => ({ default: module.Columns })));

export function Columns(props: ComponentProps<typeof Chart>) {
  return (
    <Suspense fallback={<Skeleton className="h-56 lg:h-auto lg:flex-1" />}>
      <Chart {...props} />
    </Suspense>
  );
}
