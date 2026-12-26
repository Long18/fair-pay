import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gooeyToast as toast } from "goey-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabaseClient } from "@/utility/supabaseClient";
import { JourneyEventTimeline } from "../components/journey-canvas/JourneyEventTimeline";
import { JourneyOverviewSheet } from "../components/journey-canvas/JourneyOverviewSheet";
import { useAdminTranslation } from "../i18n";
import type { DeleteTrackingResponse, PaginatedAdminResponse, UserTrackingEventRow, UserTrackingOverview } from "../types";
import type { JourneyPerson } from "./flow";

const DELETE_RANGES = [
  { value: "1h", labelKey: "journey.ranges.last1h" },
  { value: "24h", labelKey: "journey.ranges.last24h" },
  { value: "7d", labelKey: "journey.ranges.last7d" },
  { value: "30d", labelKey: "journey.ranges.last30d" },
  { value: "1y", labelKey: "journey.ranges.last1y" },
  { value: "all", labelKey: "journey.ranges.all" },
] as const;

interface UserTrackingSheetProps {
  person: JourneyPerson;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** What this person did outside the debt screens: where they came from, other pages, every event. */
export function UserTrackingSheet({ person, open, onOpenChange }: UserTrackingSheetProps) {
  const { tAdmin, locale } = useAdminTranslation();
  const queryClient = useQueryClient();
  const [rawEvent, setRawEvent] = useState<UserTrackingEventRow | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteRange, setDeleteRange] = useState("all");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "user-tracking", person.id],
    enabled: open,
    queryFn: async () => {
      const range = { p_user_id: person.id, p_from: null, p_to: null };
      const [overview, events] = await Promise.all([
        supabaseClient.rpc("admin_get_user_tracking_overview", range),
        supabaseClient.rpc("admin_get_user_tracking_events", { ...range, p_session_id: null, p_event_names: null, p_limit: 200, p_offset: 0 }),
      ]);
      if (overview.error) throw overview.error;
      if (events.error) throw events.error;
      return {
        overview: overview.data as UserTrackingOverview,
        events: events.data as PaginatedAdminResponse<UserTrackingEventRow>,
      };
    },
    staleTime: 15_000,
  });

  const deletion = useMutation({
    mutationFn: async () => {
      const { data: result, error: rpcError } = await supabaseClient.rpc("admin_delete_user_tracking", {
        p_user_id: person.id,
        p_time_range: deleteRange,
      });
      if (rpcError) throw rpcError;
      return result as unknown as DeleteTrackingResponse;
    },
    onSuccess: (result) => {
      toast.success(tAdmin("journey.deleted", { events: result.deleted_events, sessions: result.deleted_sessions }));
      void queryClient.invalidateQueries({ queryKey: ["admin", "user-tracking", person.id] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "debt-journey"] });
      setIsDeleteOpen(false);
    },
    onError: (deleteError) => toast.error(tAdmin("journey.deleteError", { message: deleteError.message })),
  });

  return (
    <>
      <JourneyOverviewSheet open={open} onOpenChange={onOpenChange} name={person.name} overview={data?.overview}>
        {error ? (
          <p className="text-sm text-semantic-negative">{tAdmin("layout.debtJourney.error")}</p>
        ) : (
          <JourneyEventTimeline events={data?.events.data} loading={isLoading} total={data?.events.total} onViewRaw={setRawEvent} />
        )}
        <Button variant="outline" className="w-full text-destructive" onClick={() => setIsDeleteOpen(true)}>
          {tAdmin("journey.deleteTitle")}
        </Button>
      </JourneyOverviewSheet>

      <Dialog open={!!rawEvent} onOpenChange={(isOpen) => !isOpen && setRawEvent(null)}>
        <DialogContent className="w-[min(100vw-1rem,48rem)] max-w-[calc(100vw-1rem)]">
          <DialogHeader>
            <DialogTitle>{tAdmin("journey.rawMetadata")}</DialogTitle>
            <DialogDescription>
              {rawEvent ? tAdmin("journey.rawEventTitle", { event: rawEvent.event_name, date: new Date(rawEvent.occurred_at).toLocaleString(locale) }) : null}
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-[60vh] overflow-auto rounded-lg bg-muted p-4 text-xs">{JSON.stringify(rawEvent, null, 2)}</pre>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tAdmin("journey.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{tAdmin("journey.deleteDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <Select value={deleteRange} onValueChange={setDeleteRange}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder={tAdmin("journey.deleteRangePlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {DELETE_RANGES.map((range) => (
                <SelectItem key={range.value} value={range.value}>{tAdmin(range.labelKey)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <AlertDialogFooter>
            <AlertDialogCancel>{tAdmin("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                deletion.mutate();
              }}
              disabled={deletion.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {tAdmin(deletion.isPending ? "journey.deleting" : "journey.confirmDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
