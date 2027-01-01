import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, type PanInfo } from "framer-motion";
import { useMediaQuery } from "@/hooks/ui/use-media-query";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { SPRING_GENTLE } from "@/lib/animation";
import { cn } from "@/lib/utils";
import { setRail, useRail } from "./rail-store";

interface RailBubbleProps {
  id: string;
  /** Place in the column, 0 at the bottom. */
  order: number;
  size: number;
  /** How much still shows when tucked into the edge. */
  peek: number;
  label: string;
  onPress: () => void;
  /** The button stays in view while its own panel is open. */
  staysWithPanel?: boolean;
  /** Opens a panel (rather than going to another page). */
  hasPanel?: boolean;
  /** It is performing somewhere else on the page; only its place in the column is left. */
  away?: boolean;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
  [data: `data-${string}`]: string | undefined;
}

export function RailBubble({ id, order, size, peek, label, onPress, staysWithPanel, hasPanel, away, badge, children, className, ...data }: RailBubbleProps) {
  const { node, out: railOut, hold, open } = useRail();
  const out = railOut || hold;
  const reducedMotion = useReducedMotion();
  const side = useMediaQuery("(min-width: 768px)") ? 24 : 16;
  // A flick on a touch screen pulls the bubble out or pushes it back until the page moves it again
  const [flick, setFlick] = useState<{ at: boolean; out: boolean } | null>(null);
  if (flick && flick.at !== out) setFlick(null);
  const swiped = useRef(false);

  if (!node) return null;
  const mine = open === id;
  const shown = flick ? flick.out : out;
  const gone = (mine && !staysWithPanel) || (open !== null && !mine);
  const x = gone ? side + size + 24 : mine || shown ? 0 : side + size - peek;

  const onPanEnd = (_: unknown, { offset }: PanInfo) => {
    if (Math.abs(offset.x) < 16 || Math.abs(offset.x) < Math.abs(offset.y)) return;
    swiped.current = true;
    setTimeout(() => { swiped.current = false; }, 60);
    setFlick({ at: out, out: offset.x < 0 });
  };

  return createPortal(
    <motion.button
      type="button"
      aria-label={label}
      aria-haspopup={hasPanel ? "dialog" : undefined}
      aria-expanded={hasPanel ? mine : undefined}
      tabIndex={gone ? -1 : undefined}
      aria-hidden={gone || undefined}
      data-rail-bubble={id}
      className={cn(
        "group/bubble relative shrink-0 cursor-pointer touch-pan-y select-none rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        open || away ? "pointer-events-none" : "pointer-events-auto",
        className,
      )}
      style={{ order, width: size, height: size }}
      initial={false}
      animate={{ x, rotate: x === 0 ? 0 : -12, opacity: gone || away ? 0 : 1 }}
      transition={reducedMotion ? { duration: 0 } : away ? { ...SPRING_GENTLE, opacity: { duration: 0 } } : SPRING_GENTLE}
      onPanEnd={onPanEnd}
      onClick={() => {
        if (swiped.current) return;
        setRail({ out: true });
        onPress();
      }}
      {...data}
    >
      <span className="block size-full transition-transform duration-300 ease-[cubic-bezier(.3,1.5,.5,1)] group-hover/bubble:-translate-y-1 group-hover/bubble:-rotate-6 group-active/bubble:scale-x-[.88] group-active/bubble:scale-y-[.94] motion-reduce:transform-none motion-reduce:transition-none">
        {children}
      </span>
      {badge}
    </motion.button>,
    node,
  );
}
