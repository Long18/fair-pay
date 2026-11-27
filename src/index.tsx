import React from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import { initSentry } from "./lib/sentry";
import { analytics } from "./lib/analytics";
import {
  applyConsentEnforcementFromState,
} from "./lib/analytics/consent-enforcement";
import { readConsentState } from "./lib/analytics/consent-gate";
import { analyticsManager } from "./lib/analytics/instance";
import { measureWebVitals } from "./lib/performance";
import { captureAttributionFromUrl } from "./lib/utm";
import App from "./App";

// No-op until the user grants marketing consent.
captureAttributionFromUrl();

// Sentry replay waits for experience consent, and stops again if it is revoked.
initSentry();

applyConsentEnforcementFromState(readConsentState());

// Initialize new Analytics Manager (Vercel + future providers)
analyticsManager.init();

// Initialize legacy Analytics (GA4, Mixpanel, Amplitude - if configured)
analytics.init();

// Measure Web Vitals for performance monitoring (production only)
if (import.meta.env.PROD) {
  measureWebVitals((metric) => {
    // Send performance metrics to analytics
    analytics.track({
      action: metric.name,
      category: 'web-vitals',
      label: metric.rating,
      value: Math.round(metric.value),
      properties: {
        ...metric,
        // Add additional context
        connection: (navigator as any).connection?.effectiveType || 'unknown',
        deviceMemory: (navigator as any).deviceMemory || 'unknown',
      },
    });
  });
}

const container = document.getElementById("root") as HTMLElement;
const root = createRoot(container);

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
