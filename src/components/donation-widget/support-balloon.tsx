import { useState } from "react";
import { BubbleFace } from "@/components/ui/floating-rail";
import { cn } from "@/lib/utils";

interface SupportBalloonProps {
  /** The picture chosen in Settings. Without one, or when it fails to load, the balloon is a smiling heart. */
  photo: string | null;
  floating?: boolean;
  className?: string;
}

export function SupportBalloon({ photo, floating, className }: SupportBalloonProps) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span aria-hidden className={cn("relative block size-full", floating && "motion-safe:animate-[brand-float_3.4s_ease-in-out_infinite]", className)}>
      {photo && failed !== photo ? (
        <>
          <img src="/assets/brand/bubble/balloon.webp" alt="" draggable={false} className="size-full object-contain" />
          <img
            src={photo}
            alt=""
            draggable={false}
            onError={() => setFailed(photo)}
            className="absolute left-1/4 top-[16.25%] size-1/2 rounded-full object-cover"
          />
        </>
      ) : (
        <BubbleFace who="heart" />
      )}
    </span>
  );
}
