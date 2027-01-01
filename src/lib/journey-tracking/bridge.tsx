import { isInsightsPath } from "../../../supabase/functions/_shared/tracking-privacy";
import { memo, useEffect, useRef } from "react";
import { useGetIdentity } from "@refinedev/core";
import { useLocation, useNavigationType } from "react-router";
import { useConsent } from "@/hooks/use-consent";
import type { Profile } from "@/modules/profile/types";
import { journeyTracking } from "./manager";
import { getPageSource } from "./page-source";
import { startPageTime } from "./page-time";

export const JourneyTrackingBridge = memo(() => {
  const location = useLocation();
  const excluded = isInsightsPath(location.pathname);
  const navigationType = useNavigationType();
  const isBackRef = useRef(false);
  const { data: identity } = useGetIdentity<Profile>();
  const { isExperienceAllowed } = useConsent();
  const pageTimeRef = useRef<ReturnType<typeof startPageTime> | null>(null);

  useEffect(() => {
    isBackRef.current = navigationType === "POP";
  }, [navigationType, location.key]);

  useEffect(() => {
    const pageTime = startPageTime();
    pageTimeRef.current = pageTime;
    return () => {
      pageTime.stop();
      pageTimeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (excluded) return;
    if (isExperienceAllowed) journeyTracking.init();
    else journeyTracking.stop();
  }, [excluded, isExperienceAllowed]);

  useEffect(() => {
    if (!excluded && isExperienceAllowed && identity?.id) {
      journeyTracking.identify(identity.id);
    }
  }, [excluded, identity?.id, isExperienceAllowed]);

  useEffect(() => {
    // POP is the back and forward buttons, and also the very first page
    const source = getPageSource();
    pageTimeRef.current?.setPath(location.pathname);
    if (excluded) return;
    journeyTracking.pageView(`${location.pathname}${location.search}`, {
      source,
      is_back: source !== "direct" && isBackRef.current,
    });
  }, [excluded, location.pathname, location.search, isExperienceAllowed]);

  return null;
});

JourneyTrackingBridge.displayName = "JourneyTrackingBridge";
