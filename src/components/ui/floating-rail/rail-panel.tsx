import { useRef, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion, type TargetAndTransition } from "framer-motion";
import { useTranslation } from "react-i18next";
import { XIcon } from "@/components/ui/icons";
import { useMediaQuery } from "@/hooks/ui/use-media-query";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { DURATION_S, EASING } from "@/lib/motion/tokens";
import { SPRING_GENTLE } from "@/lib/animation";
import { cn } from "@/lib/utils";

interface RailPanelProps {
  id: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Character standing on the top edge. */
  mascot?: ReactNode;
  /** "print" slides up out of the bubble like a till receipt; "card" grows out of it. Phones always get a sheet. */
  from?: "print" | "card";
  /** False keeps the page usable behind the panel (desktop only). */
  modal?: boolean;
  className?: string;
}

const HIDDEN: Record<"print" | "card" | "sheet", TargetAndTransition> = {
  print: { opacity: 0, y: 18, clipPath: "inset(92% -24px -24px -24px)" },
  card: { opacity: 0, scale: 0.4, y: 40 },
  sheet: { y: "110%" },
};

/** What a bubble opens. Escape, a press outside and, on phones, a pull downwards all close it. */
export function RailPanel({ id, open, onOpenChange, title, description, children, mascot, from = "card", modal = true, className }: RailPanelProps) {
  const sheet = !useMediaQuery("(min-width: 768px)");
  const reducedMotion = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  // `translate` sits beside the transform of the open and close animation, so the two never fight
  const pull = (y: number, back = false) => {
    if (!panel.current) return;
    panel.current.style.transition = back && !reducedMotion ? "translate 200ms ease-out" : "none";
    panel.current.style.translate = `0 ${y}px`;
  };
  const shape = sheet ? "sheet" : from;
  const hidden = reducedMotion ? { opacity: 0 } : HIDDEN[shape];
  const blocking = modal || sheet;

  return (
    // Turning a tablet swaps the kind of dialog; a fresh one closes cleanly
    <DialogPrimitive.Root key={sheet ? "sheet" : "panel"} open={open} onOpenChange={onOpenChange} modal={blocking}>
      <AnimatePresence>
        {open ? (
          <DialogPrimitive.Portal forceMount key={id}>
            {blocking ? (
              <DialogPrimitive.Overlay asChild forceMount>
                <motion.div
                  className="fixed inset-0 z-[49] bg-black/35"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: DURATION_S.normal }}
                />
              </DialogPrimitive.Overlay>
            ) : null}
            <DialogPrimitive.Content
              asChild
              forceMount
              data-lenis-prevent
              {...(description ? {} : { "aria-describedby": undefined })}
              // A docked panel stays while the person works on the page behind it
              onInteractOutside={blocking ? undefined : (e) => e.preventDefault()}
              // Keep the phone keyboard down until a field is pressed
              onOpenAutoFocus={(e) => { if (sheet) { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); } }}
              onCloseAutoFocus={(e) => { e.preventDefault(); document.querySelector<HTMLElement>(`[data-rail-bubble="${id}"]`)?.focus({ preventScroll: true }); }}
            >
              <motion.div
                ref={panel}
                className={cn(
                  "fixed z-50 flex flex-col bg-card text-card-foreground outline-none",
                  "max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[88dvh] max-md:rounded-t-3xl max-md:pb-[env(safe-area-inset-bottom)]",
                  "md:right-6 md:bottom-[5.25rem] md:max-h-[calc(100dvh-7.5rem)] md:rounded-3xl",
                  "shadow-[0_18px_50px_-8px_rgb(6_46_43/0.3)] ring-1 ring-black/5 dark:shadow-[0_18px_50px_rgb(0_0_0/0.6)] dark:ring-white/10",
                  className,
                )}
                style={{ transformOrigin: sheet ? "50% 100%" : "92% 100%" }}
                initial={hidden}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, clipPath: from === "print" && !sheet ? "inset(-24px -24px -24px -24px)" : undefined }}
                exit={{ ...hidden, transition: { duration: DURATION_S.normal, ease: EASING.in } }}
                transition={reducedMotion ? { duration: DURATION_S.fast } : from === "print" && !sheet ? { duration: 0.36, ease: EASING.out } : { ...SPRING_GENTLE, damping: 26 }}
              >
                {sheet ? (
                  <motion.div
                    aria-hidden
                    className="absolute inset-x-0 top-0 z-10 flex h-11 cursor-grab touch-none justify-center pt-2"
                    onPan={(_, { offset }) => pull(Math.max(0, offset.y))}
                    onPanEnd={(_, { offset, velocity }) => {
                      if (offset.y > 110 || velocity.y > 500) onOpenChange(false);
                      else pull(0, true);
                    }}
                  >
                    <span className="h-1 w-10 rounded-full bg-muted-foreground/35" />
                  </motion.div>
                ) : null}
                {mascot}
                <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
                {description ? <DialogPrimitive.Description className="sr-only">{description}</DialogPrimitive.Description> : null}
                {children}
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

/** 44px close button, the same in every panel. */
export function RailPanelClose({ className, label }: { className?: string; label?: string }) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Close
      aria-label={label ?? t("common.close", "Close")}
      className={cn("relative z-20 grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <XIcon className="size-5" />
    </DialogPrimitive.Close>
  );
}
