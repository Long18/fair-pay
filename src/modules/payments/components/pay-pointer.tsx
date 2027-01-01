import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { SPRING_GENTLE } from "@/lib/animation";
import { DURATION_S, EASING } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";
import { cueSeen, setPointing } from "./pay-cue";

type Step = "away" | "peek" | "duck" | "up" | "point" | "rest";

/** Look over the edge, duck, come up, point. Then point again twice, further apart, and stay quiet. */
const ACT: [Step, number][] = [
  ["peek", 900], ["duck", 380], ["up", 420], ["point", 1500],
  ["rest", 4500], ["point", 1500], ["rest", 9000], ["point", 1500], ["rest", 0],
];
/** How far it is pushed down behind the button, in percent of its own height. */
const DEPTH: Record<Step, string> = { away: "104%", peek: "40%", duck: "104%", up: "0%", point: "0%", rest: "0%" };
const face = (name: string) => `/assets/brand/bubble/peek-${name}.webp`;

interface PayPointerProps {
  text: string;
  /** The button was pressed: it cheers and stops. */
  done: boolean;
  /** Someone who already knows the button gets one quiet look over the edge. */
  quiet: boolean;
  onTap: () => void;
  /** It is on screen and about to come up. */
  onStart?: () => void;
}

/** The receipt behind the pay button. Sits in a `relative` box whose bottom is the top edge of the button. */
export function PayPointer({ text, done, quiet, onTap, onStart }: PayPointerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.9 });
  const still = useReducedMotion();
  const [at, setAt] = useState(-1);
  const [blink, setBlink] = useState(false);
  const acting = !quiet && !still && !done;
  const step: Step = quiet ? (at < 0 && !still ? "away" : "peek") : still || done ? "rest" : at < 0 ? "away" : ACT[at][0];
  const shown = step === "up" || step === "point" || step === "rest";

  useEffect(() => {
    if (!inView) return;
    if (!acting) {
      if (at >= 0) return;
      const timer = setTimeout(() => setAt(0), 700);
      return () => clearTimeout(timer);
    }
    const wait = at < 0 ? 700 : ACT[at][1];
    if (!wait) return;
    const timer = setTimeout(() => setAt(at + 1), wait);
    return () => clearTimeout(timer);
  }, [at, inView, acting]);

  useEffect(() => {
    if (step !== "point") return;
    const taps = [330, 830].map((ms) => setTimeout(onTap, ms));
    return () => taps.forEach(clearTimeout);
  }, [step, at, onTap]);

  useEffect(() => { if (inView) onStart?.(); }, [inView, onStart]);

  // Counted once it has really pointed, not when the page was only passed through
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current || quiet || !inView || !(step === "point" || still)) return;
    counted.current = true;
    cueSeen();
  }, [step, quiet, still, inView]);

  useEffect(() => {
    setPointing(acting && inView && at < ACT.length - 1);
    return () => setPointing(false);
  }, [acting, inView, at]);

  useEffect(() => {
    if (still) return;
    let shut: ReturnType<typeof setTimeout>;
    const timer = setInterval(() => { setBlink(true); shut = setTimeout(() => setBlink(false), 150); }, 3700);
    return () => { clearInterval(timer); clearTimeout(shut); };
  }, [still]);

  const mood = done ? "happy" : blink ? "blink" : shown ? "look" : "open";
  const move = still ? { duration: 0 } : step === "duck" ? { duration: DURATION_S.normal, ease: EASING.in } : SPRING_GENTLE;

  return (
    <div ref={ref} aria-hidden className={cn("pointer-events-none relative select-none", quiet ? "h-9" : "h-[4.75rem]")}>
      <span className={cn("absolute bottom-0 right-3 block w-[6.75rem] overflow-hidden", quiet ? "h-9" : "h-[4.5rem]")}>
        <motion.span className="absolute inset-x-0 top-0 block aspect-[360/236]" initial={{ y: "104%" }} animate={{ y: quiet && step === "peek" ? "8%" : DEPTH[step], rotate: step === "peek" ? -4 : 0 }} transition={move}>
          {["open", "look", "blink", "happy"].map((name) => (
            <img key={name} src={face(name)} alt="" draggable={false} className={cn("absolute inset-0 size-full object-contain", name === mood ? "opacity-100" : "opacity-0")} />
          ))}
        </motion.span>
      </span>
      {quiet ? null : (
        <>
          <motion.span
            className="absolute bottom-[1.125rem] right-[7.75rem] w-max max-w-[calc(100%-8rem)] rounded-2xl rounded-br-md bg-foreground px-3.5 py-2 text-left text-sm font-semibold leading-snug text-background"
            style={{ transformOrigin: "100% 100%" }}
            initial={{ opacity: 0, scale: 0.5 }}
            animate={shown && !done ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.5 }}
            transition={move}
          >
            {text}
          </motion.span>
          {/* In front of the button: the finger lands on it */}
          <motion.span
            className="absolute -bottom-3.5 right-[5.5rem] z-10 block w-[3.25rem]"
            initial={{ opacity: 0, y: -8, x: 26, rotate: 30 }}
            animate={
              !shown || done
                ? { opacity: 0, y: -8, x: 26, rotate: 30 }
                : step === "point"
                  ? { opacity: 1, x: 0, rotate: 0, y: [-10, -14, 4, -12, 4, 0] }
                  : { opacity: 1, x: 0, rotate: 0, y: 0 }
            }
            transition={still ? { duration: 0 } : step === "point" ? { ...SPRING_GENTLE, y: { duration: 1.1, times: [0, 0.16, 0.3, 0.55, 0.75, 1], ease: EASING.inOut } } : SPRING_GENTLE}
          >
            <img src="/assets/brand/bubble/point.webp" alt="" draggable={false} className="w-full" />
          </motion.span>
        </>
      )}
    </div>
  );
}
