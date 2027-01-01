import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Z_FLOATING } from "@/lib/floating-tokens";
import { cn } from "@/lib/utils";
import { usePointing } from "@/modules/payments/components/pay-cue";
import { isClear } from "./is-clear";
import { setRail, useRail } from "./rail-store";

const GREETING_MS = 1900;
const SETTLE_MS = 180;
const LEAVE_MS = 260;
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]),textarea,[contenteditable="true"]';

/**
 * The one column for floating bubbles, on the right edge. Bubbles say hello, then tuck into the
 * edge. They come out again on hover or focus, and wherever the page under them is empty.
 */
export function FloatingRail() {
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const { open } = useRail();
  const reducedMotion = useReducedMotion();
  const [typing, setTyping] = useState(false);
  const near = useRef(false);
  const clear = useRef(false);
  const greeting = useRef(true);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The bubbles wait at the edge while the receipt points at the pay button
  const pointing = usePointing();
  const waits = useRef(pointing);
  const show = () => setRail({ out: near.current || (!waits.current && (clear.current || greeting.current)) });
  useEffect(() => { waits.current = pointing; show(); }, [pointing]);

  useEffect(() => {
    setRail({ node: ref.current });
    return () => setRail({ node: null, open: null, out: false });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { greeting.current = false; show(); }, GREETING_MS);
    show();
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let lastY = window.scrollY;
    const measure = () => {
      const el = ref.current;
      if (!el || document.hidden) return;
      const rect = el.getBoundingClientRect();
      clear.current = rect.height > 0 && isClear(rect, el);
      show();
    };
    const settle = () => { clearTimeout(timer); timer = setTimeout(measure, SETTLE_MS); };
    const onScroll = () => {
      if (Math.abs(window.scrollY - lastY) > 6) {
        lastY = window.scrollY;
        greeting.current = false;
        clear.current = false;
        show();
      }
      settle();
    };
    settle();
    const size = new ResizeObserver(settle);
    size.observe(document.body);
    if (ref.current) size.observe(ref.current);
    // Rows that replace a skeleton of the same height do not resize anything
    const content = new MutationObserver(settle);
    content.observe(document.getElementById("root") ?? document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", settle);
    return () => {
      clearTimeout(timer);
      size.disconnect();
      content.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", settle);
    };
  }, [pathname]);

  // The on-screen keyboard lifts everything fixed to the bottom onto the field being typed in
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const update = () => setTimeout(() => setTyping(!!document.activeElement?.matches(TYPING)), 0);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    let shut: ReturnType<typeof setTimeout>;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setRail({ blink: true });
      shut = setTimeout(() => setRail({ blink: false }), 150);
    }, 4300);
    return () => { clearInterval(timer); clearTimeout(shut); setRail({ blink: false }); };
  }, [reducedMotion]);

  const come = () => { clearTimeout(leaveTimer.current); near.current = true; show(); };
  const leave = () => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => { near.current = false; show(); }, LEAVE_MS);
  };
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  return (
    <div
      ref={ref}
      data-slot="floating-rail"
      data-open={open ?? undefined}
      className={cn(
        "pointer-events-none fixed right-0 flex flex-col-reverse items-end gap-2.5 pr-4 md:pr-6 print:hidden",
        "bottom-[calc(env(safe-area-inset-bottom)+5rem)] md:bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)]",
        typing && "invisible",
      )}
      style={{ zIndex: Z_FLOATING.pill }}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") come(); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") leave(); }}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) come(); }}
      onBlur={leave}
    />
  );
}
