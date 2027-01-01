import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { RAIL, setRailOpen, useRail } from "@/components/ui/floating-rail";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { BalloonStage } from "./acts/stage";
import { countOuting, IDLE_MS, keepQuiet, mayPerformOn, QUIET_AFTER_FLICK, QUIET_AFTER_OPEN, STOPS, waitBeforeNext } from "./acts/manners";

const ID = RAIL.support.id;
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]),textarea,[contenteditable="true"]';
/** No room right now: look again after this long without a touch. */
const TRY_AGAIN_MS = 8_000;
/** A press never waits longer than this for the burst to load. */
const LOAD_PATIENCE_MS = 250;

const loadStage = () => import("./acts/stage");
const bubble = () => document.querySelector<HTMLElement>(`[data-rail-bubble="${ID}"]`);
const seat = () => document.querySelector("[data-donate-seat]")?.getBoundingClientRect();
const home = () => {
  const r = bubble()?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth, y: window.innerHeight - 220 };
};

/** Lets the support balloon leave the column now and then to play an act, and burst when it is pressed. */
export function useBalloonActs({ enabled, photo, lang }: { enabled: boolean; photo: string | null; lang: "vi" | "en" }) {
  const { pathname } = useLocation();
  const { open, hold } = useRail();
  const reducedMotion = useReducedMotion();
  const stage = useRef<BalloonStage | null>(null);
  const [away, setAway] = useState(false);
  const [arriving, setArriving] = useState(false);
  const [nudge, setNudge] = useState(0);

  const show = useCallback(() => setRailOpen(ID, true), []);

  const burst = useCallback(async (on: BalloonStage) => {
    setArriving(true);
    try { await on.pop(seat, show); } finally {
      if (stage.current === on) stage.current = null;
      setArriving(false); setAway(false);
    }
  }, [show]);

  const build = useCallback((Stage: typeof BalloonStage) => {
    const made: BalloonStage = new Stage({
      photo, lang, home,
      onPress: () => { keepQuiet(QUIET_AFTER_OPEN); void burst(made); },
      onFlick: () => keepQuiet(QUIET_AFTER_FLICK),
    });
    stage.current = made;
    return made;
  }, [photo, lang, burst]);

  /** The bubble in the column was pressed. */
  const press = useCallback(async () => {
    keepQuiet(QUIET_AFTER_OPEN);
    if (reducedMotion || stage.current) { show(); return; }
    const loaded = await Promise.race([loadStage().catch(() => null), new Promise<null>((done) => setTimeout(done, LOAD_PATIENCE_MS, null))]);
    if (!loaded || stage.current) { show(); return; }
    const made = build(loaded.BalloonStage);
    setAway(true);
    void burst(made);
  }, [reducedMotion, show, build, burst]);

  const allowed = enabled && !reducedMotion && !hold && open === null && mayPerformOn(pathname);

  useEffect(() => {
    if (!allowed) return;
    let over = false;
    let busy = false;
    let timer: ReturnType<typeof setTimeout>;
    let scrolledFrom = window.scrollY;

    const rest = (ms = IDLE_MS) => {
      clearTimeout(timer);
      const wait = waitBeforeNext();
      if (!over && wait !== Infinity) timer = setTimeout(perform, Math.max(ms, wait));
    };
    const perform = async () => {
      if (over || busy) return;
      const blocked = document.hidden || !bubble() || document.activeElement?.matches(TYPING) || document.querySelector('[role="dialog"],[role="menu"],[role="listbox"]');
      if (blocked) { rest(TRY_AGAIN_MS); return; }
      busy = true;
      let touched = false;
      const touch = () => { touched = true; };
      window.addEventListener("scroll", touch, { passive: true, once: true });
      window.addEventListener("pointerdown", touch, { once: true });
      try {
        const [{ findSpots }, { BalloonStage: Stage }, { ACTS }, { nextAct }] = await Promise.all([import("./acts/find-spot"), loadStage(), import("./acts/acts"), import("./acts/deck")]);
        const spots = over ? [] : await findSpots(home(), STOPS, () => over || touched);
        if (over || touched || stage.current) return;
        // Nowhere to go without covering something: a small move in its own place instead
        if (!spots.length) { setNudge((n) => n + 1); return; }
        scrolledFrom = window.scrollY;
        const made = build(Stage);
        countOuting();
        setAway(true);
        await made.play(() => nextAct(ACTS), spots);
        if (stage.current === made && !over) { stage.current = null; setAway(false); }
      } catch {
        // A chunk that will not load is no reason to bother anyone
        over = true;
      } finally {
        window.removeEventListener("scroll", touch);
        window.removeEventListener("pointerdown", touch);
        busy = false;
        rest(TRY_AGAIN_MS);
      }
    };

    const onScroll = () => {
      if (Math.abs(window.scrollY - scrolledFrom) > 6) stage.current?.leave();
      if (!busy) rest();
    };
    const onInput = () => { if (!busy) rest(); };
    const onKey = () => { stage.current?.leave(); onInput(); };
    const onFocus = (e: FocusEvent) => { if ((e.target as Element).matches?.(`${TYPING},[data-rail-bubble]`)) stage.current?.leave(); };
    const onHide = () => { if (document.hidden) stage.current?.leave(); };
    const onResize = () => stage.current?.leave();

    rest();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", onInput, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      over = true;
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", onInput);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [allowed, build, pathname]);

  // A new page, or the widget going away, takes an act that is still on with it
  useEffect(() => () => { stage.current?.destroy(); stage.current = null; setAway(false); setArriving(false); }, [pathname]);

  return { away, arriving, nudge, press };
}
