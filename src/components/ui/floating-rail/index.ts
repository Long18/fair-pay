export { FloatingRail } from "./floating-rail";
export { RailBubble } from "./rail-bubble";
export { RailPanel, RailPanelClose } from "./rail-panel";
export { BubbleFace, type Mood } from "./bubble-face";
export { setRail, setRailOpen, useRail } from "./rail-store";

/** The order of the column, bottom first. */
export const RAIL = {
  quick: { id: "quick", order: 0, size: 62, peek: 36 },
  chat: { id: "chat", order: 1, size: 56, peek: 30 },
  support: { id: "support", order: 2, size: 58, peek: 27 },
  inbox: { id: "inbox", order: 3, size: 48, peek: 30 },
} as const;
