import { trackEvent } from '@/lib/analytics/track';

const tracker = { track: trackEvent };

/** Who did it comes from the sign-in on the server, so events carry no name or avatar. */
export function useTrackEvent() {
  return tracker;
}
