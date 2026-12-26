/** Journey canvas tokens — aliases to project CSS variables only. */
export const journeyPalette = {
  highlight: "var(--primary)",
  highlightAlt: "var(--chart-2)",
  dotGrid: "color-mix(in oklch, var(--border) 55%, transparent)",
  softShadow:
    "0 4px 20px color-mix(in oklch, var(--foreground) 8%, transparent), 0 1px 4px color-mix(in oklch, var(--foreground) 6%, transparent)",
  highlightShadow: "0 0 24px color-mix(in oklch, var(--primary) 24%, transparent)",
} as const;

export const journeyGradient = `linear-gradient(90deg, ${journeyPalette.highlight} 0%, ${journeyPalette.highlightAlt} 100%)`;
export const journeyMutedGradient = `linear-gradient(90deg, color-mix(in oklch, ${journeyPalette.highlight} 42%, transparent) 0%, color-mix(in oklch, ${journeyPalette.highlightAlt} 28%, transparent) 100%)`;
