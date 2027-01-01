import { cn } from "@/lib/utils";
import { useRail } from "./rail-store";

type Who = "chat" | "quick" | "heart" | "peek";
export type Mood = "open" | "happy" | "blink" | "think" | "sleep" | "worry";

interface BubbleFaceProps {
  who: Who;
  /** What it is doing. Without one it looks around, blinks, and smiles on hover. */
  mood?: Mood;
  className?: string;
}

const file = (who: Who, mood: Mood) => `/assets/brand/bubble/${who}-${mood}.webp`;

/** One character. Its faces lie on top of each other, so changing expression never waits for a picture. */
export function BubbleFace({ who, mood = "open", className }: BubbleFaceProps) {
  const { blink } = useRail();
  const idle = mood === "open";
  const shown = idle && blink ? "blink" : mood;
  const faces: Mood[] = idle ? ["open", "blink", "happy"] : [mood];
  return (
    <span aria-hidden className={cn("relative block size-full", className)}>
      {faces.map((face) => (
        <img
          key={face}
          src={file(who, face)}
          alt=""
          draggable={false}
          decoding="async"
          className={cn(
            "absolute inset-0 size-full object-contain",
            face === shown ? "opacity-100" : "opacity-0",
            idle && (face === "happy" ? "group-hover/bubble:opacity-100" : "group-hover/bubble:opacity-0"),
          )}
        />
      ))}
    </span>
  );
}
