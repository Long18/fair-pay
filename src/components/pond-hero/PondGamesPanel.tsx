import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { usePersistedState } from "@/hooks/settings/use-persisted-state";
import { useIsMobile } from "@/hooks/ui/use-mobile";
import { useHaptics } from "@/hooks/use-haptics";
import { DashboardSimSection } from "./DashboardSimSection";

/** All canvas toys. Phones opt in first because several of them are GPU-heavy. */
export function PondGamesPanel() {
  const { t } = useTranslation();
  const { tap } = useHaptics();
  const isMobile = useIsMobile();
  const [mobileEnabled, setMobileEnabled] = usePersistedState("dashboard-mobile-pond-enabled", false);

  if (!isMobile || mobileEnabled) return <DashboardSimSection />;

  return (
    <div className="pt-8 text-center">
      <p className="mb-3 px-4 text-xs text-muted-foreground">
        {t("dashboard.pond.mobileOptInHint", "Hiệu ứng ao vịt dùng GPU — bật nếu máy bạn ổn định.")}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-10"
        onClick={() => {
          tap();
          setMobileEnabled(true);
        }}
      >
        {t("dashboard.pond.mobileOptInCta", "Bật hiệu ứng ao")}
      </Button>
    </div>
  );
}
