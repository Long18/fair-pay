import { useEffect, useRef } from "react";
import { trackEvent, type TrackEventOptions } from "@/lib/analytics/track";

interface TrackOnceOptions {
  /** Changes when the screen shows something else, e.g. the person or expense id. */
  subject: string | undefined;
  /** The content is on screen, or has failed for good. */
  ready: boolean;
  /** Return null to stay silent. `loadMs` is the wait since the subject was opened. */
  build: (loadMs: number) => TrackEventOptions | null;
}

/** Sends one event per subject, the first time its content is ready. */
export function useTrackOnce({ subject, ready, build }: TrackOnceOptions) {
  const openedRef = useRef<{ subject: string; at: number } | null>(null);
  const sentRef = useRef<string | null>(null);
  const buildRef = useRef(build);

  useEffect(() => {
    buildRef.current = build;
  });

  useEffect(() => {
    if (!subject) return;
    if (openedRef.current?.subject !== subject) {
      openedRef.current = { subject, at: performance.now() };
      sentRef.current = null;
    }
    if (!ready || sentRef.current === subject) return;
    sentRef.current = subject;
    const options = buildRef.current(Math.round(performance.now() - openedRef.current.at));
    if (options) trackEvent(options);
  }, [subject, ready]);
}
