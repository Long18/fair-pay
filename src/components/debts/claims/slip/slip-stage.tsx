import { useRef, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export type SlipExit = "sent" | "back" | null;
interface Props { title: string; onClose: () => void; slip: ReactNode; children: ReactNode; top?: ReactNode; arrives: "above" | "here"; leaving?: SlipExit; onLeft?: () => void; behind?: number }

/** The slip takes the whole screen for a moment; the page underneath stays as it was. */
export function SlipStage({ title, onClose, slip, children, top, arrives, leaving = null, onLeft, behind = 0 }: Props) {
  const { t } = useTranslation();
  const calm = useReducedMotion(), left = useRef(false);
  const rest = { y: 0, rotate: 0, scale: 1, opacity: 1 };
  const from = calm ? { opacity: 0 } : arrives === "above" ? { y: "-110vh", rotate: -9, scale: 0.8, opacity: 1 } : { y: 36, scale: 0.94, opacity: 0 };
  const gone = calm ? { opacity: 0 } : leaving === "sent" ? { y: [0, 26, -1100], rotate: [0, 2, -11], scale: [1, 0.96, 0.55], opacity: 1 } : { y: 30, scale: 0.92, opacity: 0 };
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay asChild><motion.div className="fixed inset-0 z-[100] bg-background/92 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: 0.28, delay: leaving === "sent" ? 0.5 : 0 }} /></DialogPrimitive.Overlay>
        <DialogPrimitive.Content aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()} className="fixed inset-0 z-[101] flex flex-col overflow-x-hidden overflow-y-auto outline-none">
          <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-1 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
            <motion.div animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: 0.18 }} className="mb-4 px-5">
              <div className="flex min-h-11 items-center justify-between gap-3">
                <DialogPrimitive.Title className="text-lg font-semibold text-foreground">{title}</DialogPrimitive.Title>
                <Button variant="ghost" size="icon" className="-mr-2 size-11 shrink-0" onClick={onClose} aria-label={t("common.close")}><XIcon className="size-5" /></Button>
              </div>
              {top}
            </motion.div>
            <motion.div className="relative" initial={from} animate={leaving ? gone : rest} onAnimationComplete={() => { if (leaving && !left.current) { left.current = true; onLeft?.(); } }}
              transition={leaving === "sent" && !calm ? { duration: 0.8, times: [0, 0.25, 1], ease: ["easeOut", "easeIn"] } : leaving ? { duration: 0.24 } : { type: "spring", stiffness: 150, damping: 17 }}>
              {Array.from({ length: Math.min(2, behind) }, (_, i) => <div key={i} aria-hidden className="absolute inset-x-[34px] bottom-8 top-1 rounded-[5px] border-4 border-white bg-[#00716F] shadow-md" style={{ transform: `rotate(${i ? -3.2 : 2.6}deg)`, opacity: 0.75 - i * 0.2 }} />)}
              {slip}
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: 0.18, delay: leaving || calm ? 0 : 0.16 }} className="px-6 pt-3">{children}</motion.div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
