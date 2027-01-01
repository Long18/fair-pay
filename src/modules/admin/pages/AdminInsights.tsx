import { useState } from "react";
import { useSearchParams } from "react-router";
import { MotionPageShell } from "@/lib/motion";
import { AdminTabs, AdminTabsContent } from "../components/AdminTabs";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { TrackingHealthSection } from "./admin-marketing/tracking-health-section";
import { TrafficTab } from "./admin-insights/traffic";
import { JourneysTab } from "./admin-insights/journeys";
import { VisitorPage } from "./admin-insights/visitor";
import { FunnelTab, RetentionTab } from "./admin-insights/conversion";
import { LiveTab } from "./admin-insights/live";
import { useText } from "./admin-insights/use-text";
import type { Days } from "./admin-insights/model";

const tabs = ["traffic", "journeys", "health", "funnel", "retention", "live"] as const;

export default function AdminInsights() {
  const { t } = useText();
  const [params, setParams] = useSearchParams();
  const [days, onDays] = useState<Days>(30);
  const requested = params.get("tab");
  const visitor = requested === "journey" && params.get("visitor");
  const active = requested === "journey" ? "journeys" : (tabs.find((tab) => tab === requested) ?? "traffic");
  return (
    <MotionPageShell className="min-w-0 space-y-4">
      <AdminTabs
        value={active}
        onValueChange={(tab) => setParams({ tab }, { replace: true })}
        header={<AdminPageHeader title={t("title")} description={t("subtitle")} />}
        items={tabs.map((value) => ({ value, label: t(value) }))}
      >
        <AdminTabsContent value="traffic">
          <TrafficTab days={days} onDays={onDays} />
        </AdminTabsContent>
        <AdminTabsContent value="journeys">
          {visitor ? <VisitorPage visitor={visitor} /> : <JourneysTab />}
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
