import { useSearchParams } from "react-router";
import { MotionPageShell } from "@/lib/motion";
import { AdminTabs, AdminTabsContent } from "../components/AdminTabs";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { TrackingHealthSection } from "./admin-marketing/tracking-health-section";
import { TrafficTab } from "./admin-insights/traffic";
import { JourneysTab } from "./admin-insights/journeys";
import { FunnelTab, RetentionTab } from "./admin-insights/conversion";
import { LiveTab } from "./admin-insights/live";
import { useText } from "./admin-insights/use-text";
import { RANGES, type Days } from "./admin-insights/model";

const tabs = ["traffic", "journeys", "health", "funnel", "retention", "live"] as const;

export default function AdminInsights() {
  const { t } = useText();
  const [params, setParams] = useSearchParams();
  const days = RANGES.find((range) => String(range) === params.get("days")) ?? 30;
  /** What is being looked at stays when the tab changes. The open visitor does not. */
  const go = (changes: Record<string, string>) => {
    const next = new URLSearchParams(changes);
    for (const key of ["tab", "days", "source", "campaign", "medium"]) {
      const value = params.get(key);
      if (value !== null && !next.has(key)) next.set(key, value);
    }
    setParams(next, { replace: true });
  };
  const onDays = (range: Days) => go({ days: String(range) });
  const requested = params.get("tab");
  const active = requested === "journey" ? "journeys" : (tabs.find((tab) => tab === requested) ?? "traffic");
  return (
    <MotionPageShell className="min-w-0 space-y-4">
      <AdminTabs
        value={active}
        onValueChange={(tab) => go({ tab })}
        header={<AdminPageHeader title={t("title")} description={t("subtitle")} />}
        items={tabs.map((value) => ({ value, label: t(value) }))}
      >
        <AdminTabsContent value="traffic">
          <TrafficTab days={days} onDays={onDays} />
        </AdminTabsContent>
        <AdminTabsContent value="journeys">
          <JourneysTab />
        </AdminTabsContent>
        <AdminTabsContent value="health">
          <TrackingHealthSection />
        </AdminTabsContent>
        <AdminTabsContent value="funnel">
          <FunnelTab days={days} onDays={onDays} />
        </AdminTabsContent>
        <AdminTabsContent value="retention">
          <RetentionTab days={days} onDays={onDays} />
        </AdminTabsContent>
        <AdminTabsContent value="live">
          <LiveTab />
        </AdminTabsContent>
      </AdminTabs>
    </MotionPageShell>
  );
}
