import type { SVGProps } from "react";

export type SheetState = "unpaid" | "waiting" | "partial" | "paid";

const RECEIPT = "M3 1H13A1 1 0 0 1 14 2V13.4L12 15 10 13.4 8 15 6 13.4 4 15 2 13.4V2A1 1 0 0 1 3 1Z";
const FACE: Record<SheetState, string> = {
  unpaid: "M5.6 5.2V6.9M10.4 5.2V6.9M6.2 10.2H9.8",
  waiting: "M4.5 6.2Q5.6 7.4 6.7 6.2M9.3 6.2Q10.4 7.4 11.5 6.2M7.2 10H8.8",
  partial: "M5.6 5.2V6.9M10.4 5.2V6.9M6.2 10Q8 10.6 9.8 9.4",
  paid: "M4.5 6.6Q5.6 5 6.7 6.6M9.3 6.6Q10.4 5 11.5 6.6M5.6 9.3Q8 12 10.4 9.3",
};

/** The receipt from the icon at text size: straight face, asleep, half smile, happy. */
export function StateGlyph({ state, ...props }: { state: SheetState } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden {...props}>
      <path d={RECEIPT} />
      <path d={FACE[state]} fill="none" stroke="var(--card)" strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  );
}
