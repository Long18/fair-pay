import { useList } from "@refinedev/core";
import { format } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import type { DateRange as PickedRange } from "react-day-picker";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CalendarIcon, DownloadIcon } from "@/components/ui/icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DateRangePreset } from "@/hooks/analytics/use-spending-summary";
import type { Group } from "@/modules/groups/types";

export type SpendingGroup = Pick<Group, "id" | "name">;

interface SpendingToolbarProps {
  preset: DateRangePreset;
  onPresetChange: (preset: DateRangePreset) => void;
  picked?: PickedRange;
  onPick: (range?: PickedRange) => void;
  group?: SpendingGroup;
  onGroupChange: (group?: SpendingGroup) => void;
  canExport: boolean;
  onExportExpenses: () => void;
  onExportSummary: () => void;
  onExportPdf: () => void;
}

const TRIGGER = "h-9 w-auto min-w-0 rounded-lg bg-card px-3 text-xs shadow-none";

export function SpendingToolbar(props: SpendingToolbarProps) {
  const { preset, picked, group } = props;
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith("vi") ? vi : enUS;
  const { query } = useList<Group>({ resource: "groups", pagination: { mode: "off" }, meta: { select: "id, name" } });
  const groups = query.data?.data ?? [];

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-card p-3">
      <Select value={preset} onValueChange={(value) => props.onPresetChange(value as DateRangePreset)}>
        <SelectTrigger aria-label={t("analytics.timePeriod")} className={TRIGGER}>
          <CalendarIcon className="mr-1 hidden size-4 text-muted-foreground sm:block" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="this_month">{t("analytics.thisMonth")}</SelectItem>
          <SelectItem value="last_month">{t("analytics.lastMonth")}</SelectItem>
          <SelectItem value="this_year">{t("analytics.thisYear")}</SelectItem>
          <SelectItem value="last_year">{t("analytics.lastYear")}</SelectItem>
          <SelectItem value="all_time">{t("analytics.allTime")}</SelectItem>
          <SelectItem value="custom">{t("analytics.custom")}</SelectItem>
        </SelectContent>
      </Select>

      {preset === "custom" ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="h-9 rounded-lg px-3 text-xs font-normal shadow-none">
              {picked?.from
                ? `${format(picked.from, "dd/MM/yyyy")}${picked.to ? ` – ${format(picked.to, "dd/MM/yyyy")}` : ""}`
                : t("analytics.pickDate")}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="range" defaultMonth={picked?.from} selected={picked} onSelect={props.onPick} captionLayout="dropdown" locale={locale} />
          </PopoverContent>
        </Popover>
      ) : null}

      <Select value={group?.id ?? "all"} onValueChange={(id) => props.onGroupChange(groups.find((item) => item.id === id))}>
        <SelectTrigger aria-label={t("analytics.group")} className={`${TRIGGER} max-w-36 sm:max-w-60`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("analytics.allGroups")}</SelectItem>
          {groups.map((item) => (
            <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="ml-auto h-9 shrink-0 gap-1.5 px-3 text-xs" disabled={!props.canExport} aria-label={t("spending.export", "Export")}>
            <DownloadIcon className="size-4" />
            <span className="hidden sm:inline">{t("spending.export", "Export")}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className="min-h-10" onSelect={props.onExportExpenses}>{t("spending.exportExpenses", "Expenses (CSV)")}</DropdownMenuItem>
          <DropdownMenuItem className="min-h-10" onSelect={props.onExportSummary}>{t("spending.exportSummary", "Summary table (CSV)")}</DropdownMenuItem>
          <DropdownMenuItem className="min-h-10" onSelect={props.onExportPdf}>{t("spending.exportPdf", "Report (PDF)")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
