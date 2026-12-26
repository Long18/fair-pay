import { useCallback, useEffect, useRef, useState } from "react";
import { loadTableModels } from "./load-models";
import { createTableScene, type TableScene } from "./table-scene";

const isDark = () => document.documentElement.classList.contains("dark");

type Options = {
  meal: number;
  calm: boolean;
  /** Seat the people. Runs once the models are in. */
  onReady: (scene: TableScene) => void;
  onFail: () => void;
};

/**
 * Puts the 3D table in `slotRef`, keeps the name tags in `pillsRef` on top of their owners
 * and frees the graphics memory when the page moves on.
 */
export function useTableScene({ meal, calm, onReady, onFail }: Options) {
  const slotRef = useRef<HTMLDivElement>(null);
  const pillsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const sceneRef = useRef<TableScene | null>(null);
  const [live, setLive] = useState(false);
  const callbacks = useRef({ onReady, onFail });
  useEffect(() => {
    callbacks.current = { onReady, onFail };
  });

  useEffect(() => {
    const box = slotRef.current;
    if (!box) return;
    let cancelled = false;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full";
    box.append(canvas);

    const placePills = () => {
      const width = canvas.clientWidth;
      pillsRef.current.forEach((pill, i) => {
        if (!pill || !sceneRef.current) return;
        const { label, front } = sceneRef.current.anchors(i);
        const half = pill.offsetWidth / 2 + 6;
        const x = Math.min(width - half, Math.max(half, label.x));
        const y = front ? label.y : Math.max(pill.offsetHeight + 2, label.y);
        pill.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${front ? "0" : "-100%"})`;
      });
    };

    loadTableModels(meal)
      .then(([data, food]) => {
        if (cancelled) return;
        sceneRef.current = createTableScene({ canvas, data, food, dark: isDark(), calm, onFrame: placePills });
        callbacks.current.onReady(sceneRef.current);
        requestAnimationFrame(() => requestAnimationFrame(() => !cancelled && setLive(true)));
      })
      .catch(() => !cancelled && callbacks.current.onFail());

    const theme = new MutationObserver(() => sceneRef.current?.setDark(isDark()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      cancelled = true;
      theme.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
      canvas.remove();
      setLive(false);
    };
  }, [calm, meal]);

  /** The person nearest a point on screen, among those `accept` allows. */
  const seatNear = useCallback((x: number, y: number, accept: (seat: number) => boolean, slack = 1) => {
    const box = slotRef.current?.getBoundingClientRect();
    const table = sceneRef.current;
    if (!box || !table) return null;
    let nearest: number | null = null;
    let best = Math.max(46, box.width * 0.085) * slack;
    for (let i = 0; i < table.seatCount(); i++) {
      if (!accept(i)) continue;
      const { body, stack, label } = table.anchors(i);
      for (const p of [body, stack, label]) {
        const d = Math.hypot(p.x + box.left - x, p.y + box.top - y);
        if (d < best) {
          best = d;
          nearest = i;
        }
      }
    }
    return nearest as number | null;
  }, []);

  return { slotRef, pillsRef, sceneRef, live, seatNear };
}
