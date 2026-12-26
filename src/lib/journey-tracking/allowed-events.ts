/** The names live next to the function that stores them. Add new ones there. */
import {
  ALLOWED_TRACKING_EVENT_NAMES,
  ALLOWED_TRACKING_EVENT_SET,
} from "../../../supabase/functions/_shared/allowed-tracking-events";

export { ALLOWED_TRACKING_EVENT_NAMES, ALLOWED_TRACKING_EVENT_SET };

export type AllowedTrackingEventName = (typeof ALLOWED_TRACKING_EVENT_NAMES)[number];

export function isAllowedTrackingEventName(eventName: string): eventName is AllowedTrackingEventName {
  return ALLOWED_TRACKING_EVENT_SET.has(eventName);
}
