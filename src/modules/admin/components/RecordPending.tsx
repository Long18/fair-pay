import { Skeleton } from "@/components/ui/skeleton";
import { useAdminTranslation } from "../i18n";
import { AdminEmptyState } from "./AdminEmptyState";

/** The pane of a linked record while it loads, or when it is no longer there. */
export function RecordPending({ missing }: { missing: boolean }) {
  const { tAdmin } = useAdminTranslation();
  if (missing) {
    return <AdminEmptyState scene="lost" title={tAdmin("layout.shell.recordMissing")} description={tAdmin("layout.shell.recordMissingHelp")} />;
  }
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{tAdmin("common.loading")}</span>
      <Skeleton className="h-14" />
      <Skeleton className="h-32" />
    </div>
  );
}
