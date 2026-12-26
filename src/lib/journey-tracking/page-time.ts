import { SESSION_IDLE_MS } from "./activity";
import { journeyTracking } from "./manager";

const MIN_ACTIVE_MS = 1000;

/**
 * Measures how long each page was really on screen. Time in the background does
 * not count. One visit to a page can send several `page_engaged` events (one each
 * time it goes to the background), so add up `active_ms` when reading them.
 */
export function startPageTime() {
  let path = window.location.pathname;
  let visibleSince: number | null = document.visibilityState === "hidden" ? null : performance.now();

  const report = () => {
    if (visibleSince === null) return;
    const activeMs = Math.min(Math.round(performance.now() - visibleSince), SESSION_IDLE_MS);
    visibleSince = null;
    if (activeMs < MIN_ACTIVE_MS) return;
    journeyTracking.trackEvent({
      event_name: "page_engaged",
      event_category: "navigation",
      page_path: path,
      properties: { active_ms: activeMs },
    });
  };

  const handleVisibility = () => {
    if (document.visibilityState === "hidden") report();
    else visibleSince ??= performance.now();
  };

  document.addEventListener("visibilitychange", handleVisibility);
  window.addEventListener("pagehide", report);

  return {
    setPath(nextPath: string) {
      if (nextPath === path) return;
      report();
      path = nextPath;
      if (document.visibilityState !== "hidden") visibleSince = performance.now();
    },
    stop() {
      report();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", report);
    },
  };
}
