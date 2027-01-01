import type { CSSProperties } from "react";

/**
 * Bencho blocks read these custom properties; map them to FairPay tokens
 * on each component root so nothing leaks into global scope.
 */
export const benchoTokenStyle = {
  "--bg": "var(--background)",
  "--board": "var(--background)",
  "--card": "var(--card)",
  "--fill-on": "var(--foreground)",
  "--fill-slab": "var(--card)",
  "--fill-on-rgb": "var(--foreground-rgb, 10 10 10)",
  "--ink-rgb": "var(--foreground-rgb, 10 10 10)",
  "--font-ui": "var(--font-sans)",
  "--ink": "var(--foreground)",
  "--pane-edge": "var(--border)",
} as CSSProperties;
