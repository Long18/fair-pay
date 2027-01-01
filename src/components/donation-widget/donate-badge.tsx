import { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";
import { usePicture } from "./use-picture";

interface DonateBadgeProps {
  photo: string | null;
  arriving?: boolean;
  /** Goes up by one each time there is something to thank for. */
  thanks: number;
}

const WORDS_MS = 1800;

/** The picture from the balloon, sitting on the edge of the panel. Poking it is only for fun, so it is not a tab stop. */
export function DonateBadge({ photo, arriving = false, thanks }: DonateBadgeProps) {
  const { t } = useTranslation();
  const picture = usePicture(photo);
  const hop = useAnimationControls();
  const reducedMotion = useReducedMotion();
  const [words, setWords] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pokes = useRef(0);
  const wasArriving = useRef(arriving);

  const say = (line: string) => {
    setWords(line);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setWords(null), WORDS_MS);
    if (!reducedMotion) void hop.start({ y: [0, -34, 0, -8, 0], scaleY: [0.9, 1.06, 0.92, 1, 1], transition: { duration: 0.6, times: [0, 0.35, 0.7, 0.85, 1] } });
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const landed = wasArriving.current && !arriving;
    wasArriving.current = arriving;
    if (!landed) return;
    const next = setTimeout(() => say(t("donation.caught", "You caught me!")));
    return () => clearTimeout(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only landing counts
  }, [arriving]);
  useEffect(() => {
    if (!thanks) return;
    const next = setTimeout(() => say(t("donation.thanks", "Thank you!")));
    return () => clearTimeout(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new thank-you counts
  }, [thanks]);

  const poke = () => {
    const lines = [t("donation.poke1", "Ouch!"), t("donation.poke2", "That tickles"), t("donation.poke3", "Got a coffee for me?")];
    say(lines[pokes.current++ % lines.length]);
  };

  return (
    <span aria-hidden data-donate-seat className={cn("absolute -top-[3.125rem] left-1/2 z-20 -ml-[1.9375rem] size-[3.875rem]", arriving && "invisible")}>
      <motion.span animate={hop} onClick={poke} className="block size-full cursor-pointer select-none" style={{ transformOrigin: "50% 100%" }}>
        {picture ? (
          <img src={picture} alt="" draggable={false} className="size-full rounded-full border-4 border-[#F4602F] bg-white object-cover" />
        ) : (
          <img src="/assets/brand/bubble/heart-happy.webp" alt="" draggable={false} className="size-full object-contain" />
        )}
      </motion.span>
      {words ? (
        <span className="pointer-events-none absolute right-full top-0 mr-2 w-max rounded-2xl rounded-br-sm bg-foreground px-3 py-1.5 text-[15px] font-semibold text-background animate-in fade-in-0 motion-reduce:animate-none">
          {words}
        </span>
      ) : null}
    </span>
  );
}
