import { lazy, Suspense, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCwIcon } from "@/components/ui/icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { TRUSTED_FROM } from "../../debt-journey/use-debt-journey";
import { PanelCard } from "../admin-marketing/panel-card";
import type { Days } from "./model";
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
      {[7, 30, 90].map((n) => (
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

/** PanelCard without the extra space its header and body bring from the base card. */
export function Panel({ className, ...props }: ComponentProps<typeof PanelCard>) {
  return (
    <PanelCard
      className={cn(
        "[&>[data-slot=card-header]]:mb-0 [&>[data-slot=card-header]]:pt-0 [&>[data-slot=card-content]]:py-0 [&>[data-slot=card-content]]:last:pb-0",
        className,
      )}
      {...props}
    />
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
  return <Note>{t(of, { when })}</Note>;
}

/** The shape of what is coming, so nothing jumps when it arrives. */
export function ReadState({
  error,
  retry,
  live,
  cards = 0,
}: {
  error: boolean;
  retry: () => void;
  live?: boolean;
  cards?: 3 | 4 | 0;
}) {
  const { t, tAdmin } = useText();
  if (error)
    return (
      <Card role="alert">
        <AdminEmptyState
          scene="oops"
          title={t(live ? "liveError" : "error")}
          action={{ label: t("refresh"), onClick: retry }}
        />
      </Card>
    );
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{tAdmin("common.loading")}</span>
      {cards > 0 && (
        <div className={cn("grid", cards === 4 ? "grid-cols-2 gap-3 lg:grid-cols-4" : "grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:gap-3")}>
          {Array.from({ length: cards }, (_, i) => (
            <Skeleton key={i} className={cards === 4 ? "h-[122px]" : "h-[72px]"} />
          ))}
        </div>
      )}
      {cards > 0 ? (
        <Skeleton className="h-72" />
      ) : (
        <Card className="divide-y">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex h-14 items-center gap-3 px-3">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="ml-auto h-4 w-20" />
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

const DailyColumns = lazy(() => import("./charts").then((module) => ({ default: module.Columns })));
const TrendLine = lazy(() => import("./charts").then((module) => ({ default: module.TrendLine })));

export function Columns(props: ComponentProps<typeof DailyColumns>) {
  return (
    <Suspense fallback={<Skeleton className="h-56" />}>
      <DailyColumns {...props} />
    </Suspense>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  return (
    <Suspense fallback={<Skeleton className="h-[26px] w-20" />}>
      <TrendLine values={values} />
    </Suspense>
  );
}
