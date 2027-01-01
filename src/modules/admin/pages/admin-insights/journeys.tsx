import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { gooeyToast as toast } from "goey-toast";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { Trash2Icon } from "@/components/ui/icons";
import { AdminEmptyState } from "../../components/AdminEmptyState";
import { AdminFilterChips } from "../../components/AdminFilterChips";
import { AdminPageToolbar } from "../../components/AdminPageToolbar";
import { read, useVisitors } from "./api";
import { selectedGuests, visibleVisitors, type Guest } from "./model";
import { useText } from "./use-text";
import { Pick, ReadState } from "./shared";
import { VisitorDesk } from "./visitor";
import { VisitorList } from "./visitor-list";

/** First line of the list: how many are shown, tick them all, delete the ticked ones. */
function SelectionBar({
  rows,
  checked,
  onChecked,
}: {
  rows: Guest[];
  checked: Set<string>;
  onChecked: (ids: Set<string>) => void;
}) {
  const { t, tAdmin } = useText();
  const [pending, setPending] = useState<Guest[]>([]);
  const cache = useQueryClient();
  const selected = selectedGuests(rows, checked);
  const all = selected.length === rows.length;
  const remove = useMutation({
    mutationFn: (guests: Guest[]) => read("delete", { p_visitors: guests.flatMap((guest) => guest.ids) }),
    retry: false,
    onSuccess: async () => {
      setPending([]);
      onChecked(new Set());
      toast.success(t("deleted"));
      await cache.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: () => {
      toast.error(t("deleteError"));
    },
  });
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b pl-3 pr-2">
      <label className="flex min-w-0 cursor-pointer items-center gap-3 text-xs text-muted-foreground">
        <Checkbox
          aria-label={t("selectShown")}
          checked={all ? true : selected.length ? "indeterminate" : false}
          onCheckedChange={() => onChecked(new Set(all ? [] : rows.map((row) => row.visitor)))}
        />
        <span className="truncate">
          {selected.length
            ? t("selected", { count: selected.length })
            : t("visitorCount", { count: rows.length })}
        </span>
      </label>
      {!!selected.length && (
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto text-destructive hover:text-destructive"
          onClick={() => setPending(selected)}
        >
          <Trash2Icon />
          {tAdmin("common.delete")}
        </Button>
      )}
      <AlertDialog
        open={!!pending.length}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setPending([]);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(pending.length === 1 ? "deleteOne" : "deletePrompt", { count: pending.length })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteDetail")} {tAdmin("common.notReversible")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>{tAdmin("common.cancel")}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={remove.isPending || !pending.length}
              onClick={() => remove.mutate(pending)}
            >
              {tAdmin("common.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function JourneysTab() {
  const { t, tAdmin, known, capital, pageName } = useText();
  const [params, setParams] = useSearchParams();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const page = params.get("page");
  const filters = {
    search,
    who: params.get("who"),
    source: params.get("source"),
    device: params.get("device"),
    country: params.get("country"),
  };
  const query = useVisitors(page);
  const set = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };
  const toggle = (id: string) =>
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const rows = query.data ?? [];
  const shown = visibleVisitors(rows, filters);
  const options = (key: "sources" | "devices" | "countries") =>
    Array.from(new Set(rows.flatMap((r) => r[key]))).sort();
  const who = (value: string) => t(value === "signed" ? "signed" : "anonymous");
  const active = (
    [
      ["page", page, (value: string) => capital(pageName(value))],
      ["who", filters.who, who],
      ["source", filters.source, known],
      ["device", filters.device, known],
      ["country", filters.country, String],
    ] as const
  ).flatMap(([key, value, format]) =>
    value ? [{ key, label: `${t(key)}: ${format(value)}`, onRemove: () => set({ [key]: null }) }] : [],
  );
  const clear = () => {
    setSearch("");
    set({ page: null, who: null, source: null, device: null, country: null });
  };
  return (
    <VisitorDesk rows={shown} first>
      {(list) => (
        <>
      <AdminPageToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("search")}
        filterCount={active.length}
        filterContent={
          <div className="grid gap-2 sm:grid-cols-2">
            <Pick
              label={t("who")}
              options={["signed", "anonymous"]}
              value={filters.who}
              onChange={(v) => set({ who: v })}
              format={who}
            />
            <Pick
              label={t("source")}
              options={options("sources")}
              value={filters.source}
              onChange={(v) => set({ source: v })}
              format={known}
            />
            <Pick
              label={t("device")}
              options={options("devices")}
              value={filters.device}
              onChange={(v) => set({ device: v })}
              format={known}
            />
            <Pick
              label={t("country")}
              options={options("countries")}
              value={filters.country}
              onChange={(v) => set({ country: v })}
            />
          </div>
        }
      />
      <AdminFilterChips filters={active} onClearAll={clear} />
      {query.isError || !query.data ? (
        <ReadState error={query.isError} retry={query.refetch} />
      ) : (
        <Card className="min-h-0 flex-1 justify-center overflow-hidden">
          {shown.length ? (
            <>
              <SelectionBar rows={shown} checked={checked} onChecked={setChecked} />
              <VisitorList
                groups={[[null, shown]]}
                selection={{ checked, toggle }}
                now={query.dataUpdatedAt}
                {...list}
              />
            </>
          ) : rows.length || active.length ? (
            <AdminEmptyState
              scene="search"
              title={t("noMatch")}
              description={t("noMatchHelp")}
              action={{ label: tAdmin("common.clearFilters"), onClick: clear }}
            />
          ) : (
            <AdminEmptyState scene="sleep" title={t("noData")} description={t("noVisitorsHelp")} />
          )}
        </Card>
      )}
        </>
      )}
    </VisitorDesk>
  );
}
