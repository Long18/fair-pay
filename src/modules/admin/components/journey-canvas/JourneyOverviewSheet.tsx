import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAdminTranslation } from "../../i18n";
import type { UserTrackingOverview } from "../../types";

interface JourneyOverviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  overview: UserTrackingOverview | undefined;
  name: string | null;
  children?: ReactNode;
}

export function JourneyOverviewSheet({
  open,
  onOpenChange,
  overview,
  name,
  children,
}: JourneyOverviewSheetProps) {
  const { tAdmin } = useAdminTranslation();
  const sections = [
    { title: tAdmin("journey.topPages"), rows: overview?.top_pages },
    { title: tAdmin("journey.topCtas"), rows: overview?.top_ctas },
    { title: tAdmin("journey.flows"), rows: overview?.recent_flows },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{tAdmin("layout.debtJourney.allActivity")}</SheetTitle>
          <SheetDescription>{name}</SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-6">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">{tAdmin("journey.totalSessions")}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{overview?.total_sessions ?? 0}</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">{tAdmin("journey.totalEvents")}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{overview?.total_events ?? 0}</p>
            </div>
            <div className="col-span-2 rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">{tAdmin("journey.latestSource")}</p>
              <p className="mt-1 font-medium">{overview?.top_sources?.[0]?.name ?? "direct"}</p>
            </div>
          </div>

          {sections.map(({ title, rows }) => rows?.length ? (
            <div key={title} className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
              <div className="flex flex-wrap gap-2">
                {rows.slice(0, 8).map((row) => (
                  <Badge key={row.name} variant="secondary">
                    {row.name} ({row.count})
                  </Badge>
                ))}
              </div>
            </div>
          ) : null)}

          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
