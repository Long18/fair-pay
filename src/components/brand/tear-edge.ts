import { tearOffsets } from "./tear";

/** CSS clip for a small label whose one side is the pair's own torn edge. */
export function tornLabelClip(seed: string, side: "left" | "right") {
  const edge = tearOffsets(seed, 100, 12.5, 2.2).slice(0, 9).map((o, i) => {
    const inset = (3.2 + Math.max(-3, Math.min(3, o))).toFixed(1);
    return `${side === "left" ? `${inset}px` : `calc(100% - ${inset}px)`} ${Math.min(100, i * 12.5)}%`;
  });
  return side === "left" ? `polygon(${edge.join(",")},100% 100%,100% 0)` : `polygon(0 0,${edge.join(",")},0 100%)`;
}
