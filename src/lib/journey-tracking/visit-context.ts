import type { VisitInput } from "../../../supabase/functions/track-client-event/visit-context";
import { isExperienceConsentGiven } from "@/lib/analytics/consent-gate";

type ClientHints = NonNullable<VisitInput["hints"]>;
type NavigatorWithHints = Navigator & {
  userAgentData?: ClientHints & { getHighEntropyValues?: (fields: string[]) => Promise<ClientHints> };
};

/** Collect while the batch is queued. A page closing early can still use low-entropy hints. */
export function captureVisitContext(): VisitInput {
  const data = (navigator as NavigatorWithHints).userAgentData;
  const context: VisitInput = {
    experience_consent: isExperienceConsentGiven(),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  if (data) {
    context.hints = { brands: data.brands, platform: data.platform };
    void data
      .getHighEntropyValues?.(["model", "platformVersion"])
      .then(({ model, platformVersion }) => {
        context.hints = { ...context.hints, model, platformVersion };
      })
      .catch(() => {});
  }
  return context;
}
