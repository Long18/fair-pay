import { trackEvent } from "@/lib/analytics/track";
import { getPageArea, markNotificationClicked } from "@/lib/journey-tracking/page-source";
import type { Notification } from "../types";

export function trackNotificationClick(
  notification: Notification,
  source: "panel" | "popup",
  target: string | null | undefined,
): void {
  if (target) markNotificationClicked();
  trackEvent({
    eventName: "notification_clicked",
    flowName: "notification",
    stepName: "clicked",
    properties: {
      notification_type: notification.type,
      source,
      destination: target ? getPageArea(target) : "none",
      was_unread: !notification.is_read,
      age_hours: Math.round((Date.now() - new Date(notification.created_at).getTime()) / 3_600_000),
    },
  });
}
