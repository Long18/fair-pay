import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { ChevronsDown } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials } from "@/components/user-display";
import { useHaptics } from "@/hooks/use-haptics";
import { formatCurrency, formatNumber } from "@/lib/locale-utils";
import { cn } from "@/lib/utils";
import { bake, slipHeight, ROW, TOP, type Baked } from "./paper";

export interface SlipItem { id: string; label: string; amount: number; out?: boolean }
export interface SlipPerson { name: string; avatar?: string | null }
export interface SlipHandle { fill: () => void }
interface Props {
  seed: string; currency: string; items: SlipItem[]; left: SlipPerson; right: SlipPerson;
  /** stitch: the debtor says it is paid, only thread holds it. seal: the creditor makes it one sheet again. */
  mode: "stitch" | "seal";
  value: number; onChange?: (value: number) => void;
  /** The seam is closed all the way and the animation has settled. */
  onFull?: () => void;
  onToggle?: (id: string) => void;
  locked?: boolean; torn?: boolean; label: string; ref?: Ref<SlipHandle>;
}
const EXTRA = 44, SIDE = 20, SNAP = 9, WIDE = 46, THREAD = 13, REST = TOP - 22;
const density = () => Math.min(3, Math.max(2, Math.ceil(devicePixelRatio || 1)));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function TornSlip({ seed, currency, items, left, right, mode, value, onChange, onFull, onToggle, locked, torn, label, ref }: Props) {
  const box = useRef<HTMLDivElement>(null), view = useRef<HTMLCanvasElement>(null), head = useRef<HTMLDivElement>(null), a = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null);
  const { tap, success } = useHaptics();
  const [width, setWidth] = useState(0);
  const order = useMemo(() => [...items.filter((i) => !i.out), ...items.filter((i) => i.out)], [items]);
  const inside = useMemo(() => order.filter((i) => !i.out), [order]);
  const total = inside.reduce((s, i) => s + i.amount, 0), h = slipHeight(items.length), complete = inside.length === items.length;
  const end = complete ? h + 70 : TOP + inside.length * ROW;

  const toY = useCallback((v: number) => {
    if (v <= 0) return locked && !torn ? -40 : REST;
    if (v >= total) return end;
    let y = TOP, rest = v;
    for (const i of inside) { if (rest < i.amount) return y + (rest / i.amount) * ROW; rest -= i.amount; y += ROW; }
    return y;
  }, [inside, total, end, locked, torn]);
  const toValue = useCallback((y: number) => {
    const at = (y - TOP) / ROW;
    if (y < TOP + 5) return 0;
    if (at >= inside.length) return total;
    const n = Math.floor(at), before = inside.slice(0, n).reduce((s, i) => s + i.amount, 0), part = (at - n) * ROW;
    if (part < SNAP) return before;
    if (ROW - part < SNAP) return before + inside[n].amount;
    return Math.min(total, before + Math.max(1000, Math.round(((at - n) * inside[n].amount) / 1000) * 1000));
  }, [inside, total]);

  const s = useRef({ z: REST, tz: REST, low: mode === "stitch" ? WIDE : THREAD, rip: 0, shine: 2, glow: 0, raf: 0, last: 0, held: false, full: false, art: null as Baked | null, at: {} as Record<string, number>, fresh: true });
  const cb = useRef({ onFull }); cb.current = { onFull };

  const draw = useCallback(() => {
    const el = view.current, art = s.current.art; if (!el || !art) return;
    const { z, low, shine, glow } = s.current, rip = 1 - (1 - s.current.rip) ** 3, { scale, w, edge } = art, g = el.getContext("2d")!, W = w + SIDE * 2, high = mode === "stitch" ? 6 : 0;
    const gap = (y: number) => (y <= z ? high : high + (low - high) * (1 - Math.exp(-(((y - z) / 78) ** 1.4))));
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.scale(scale, scale); g.translate(EXTRA, 10);
    const C = 17, B = 6, step = 2, lip = (k: number) => (C + B) * (1 - 0.34 * k);
    const sl = (img: HTMLCanvasElement, sx: number, y: number, sw: number, dx: number, dw: number) => { if (sw > 0) g.drawImage(img, sx * scale, y * scale, sw * scale, step * scale, dx, y, dw, step); };
    if (rip > 0) for (const side of [-1, 1] as const) {
      // Refused: the thread gives way and the two halves hang apart again.
      const px = side < 0 ? SIDE : SIDE + w; g.save(); g.translate(px + side * (THREAD / 2 + rip * 12), rip * 10); g.rotate(side * -0.095 * rip); g.translate(-px, 0);
      g.drawImage(side < 0 ? art.left : art.right, SIDE, 0, w, h); g.lineCap = "round"; g.strokeStyle = "#FFE3A1"; g.lineWidth = 2.4;
      for (let y = 15, i = 0; y < h - 9; y += 13, i++) { const x = SIDE + edge(y) + side * 9, reach = 17 - 5 * ((i * 7) % 3); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - side * reach * 0.7, y - 2, x - side * reach, y + 3 + rip * (4 + (i % 3) * 3)); g.stroke(); }
      g.restore();
    }
    else for (let y = 0; y < h; y += step) {
      const q = gap(y);
      if (q < 0.4) { sl(art.whole, 0, y, w, SIDE, w); continue; }
      const e = edge(y), k = Math.min(1, q / 40), x = SIDE - q / 2, r = SIDE + q / 2, l = lip(k);
      const hold = Math.max(0, q / 2 - 5 - Math.max(0, q - 60)); sl(art.left, 0, y, e - C, x + hold, e - C - hold); sl(art.left, e - C, y, C + B, x + e - C, l);
      sl(art.right, e + C, y, w - e - C, r + e + C, w - e - C - hold); sl(art.right, e - B, y, C + B, r + e + C - l, l);
      const ink = (C / (C + B)) * l;
      g.fillStyle = `rgba(0,30,30,${0.26 * k})`; g.fillRect(x + e - C, y, ink * 0.45, step);
      g.fillStyle = `rgba(255,255,255,${0.17 * k})`; g.fillRect(x + e - C + ink * 0.45, y, ink * 0.55, step); g.fillRect(r + e + C - ink, y, ink * 0.55, step);
      g.fillStyle = `rgba(0,30,30,${0.26 * k})`; g.fillRect(r + e + C - ink * 0.45, y, ink * 0.45, step);
    }
    // Thread holds what is only claimed; what is confirmed needs none.
    g.lineCap = "round";
    for (let y = 15, i = 0; y < h - 9; y += 13, i++) {
      if (rip > 0 || (mode === "stitch" ? y > z - 3 : y < z + 5)) continue;
      const q = gap(y), e = edge(y), k = Math.min(1, q / 40), pull = 22 - 0.34 * k * 26, x1 = SIDE - q / 2 + e - 9, x2 = SIDE + q / 2 + e + 9, tilt = i % 2 ? 4 : -4;
      const line = (fx: number, fy: number, tx: number, ty: number) => { g.strokeStyle = "rgba(0,35,34,.45)"; g.lineWidth = 3.4; g.beginPath(); g.moveTo(fx, fy + 1.6); g.lineTo(tx, ty + 1.6); g.stroke(); g.strokeStyle = "#FFE3A1"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(fx, fy); g.lineTo(tx, ty); g.stroke(); };
      if (q < 34) line(x1, y - tilt, x2, y + tilt);
      else { line(x1 - 22 + pull, y - tilt, x1 + 3, y + 5); line(x2 + 22 - pull, y + tilt, x2 - 3, y + 6); }
    }
    if (mode === "seal" && !rip && z > REST + 2) {
      const to = Math.min(z, h - 3), grad = g.createLinearGradient(0, to - 120, 0, to);
      grad.addColorStop(0, "rgba(255,227,161,.3)"); grad.addColorStop(1, `rgba(255,240,200,${0.3 + 0.7 * glow})`);
      g.strokeStyle = grad; g.lineWidth = 1.6 + glow; g.shadowColor = "#FFE3A1"; g.shadowBlur = 14 * glow * scale; g.beginPath();
      for (let y = 5; y <= to; y += 3) g.lineTo(SIDE + edge(y), y);
      g.stroke(); g.shadowBlur = 0;
    }
    if (shine < 1) {
      const x = -160 + (W + 320) * shine, light = g.createLinearGradient(x - 80, 0, x + 80, 50);
      light.addColorStop(0, "rgba(255,255,255,0)"); light.addColorStop(0.5, "rgba(255,255,255,.6)"); light.addColorStop(1, "rgba(255,255,255,0)");
      g.globalCompositeOperation = "source-atop"; g.fillStyle = light; g.fillRect(-EXTRA, 0, W + EXTRA * 2, h); g.globalCompositeOperation = "source-over";
    }
    const foot = rip ? THREAD + rip * 74 : gap(h - 6), apart = 25 + Math.min(1, foot / 14) * 11 + foot / 2, bump = shine < 1 ? 1 + 0.14 * Math.sin(Math.min(1, shine * 1.6) * Math.PI) : 1;
    if (a.current) a.current.style.transform = `translate(${W / 2 - apart - 32}px,${h - 40}px) scale(${bump})`;
    if (b.current) b.current.style.transform = `translate(${W / 2 + apart - 32}px,${h - 40}px) scale(${bump})`;
    if (head.current) { const y = Math.max(REST, Math.min(z, h + 30)); head.current.style.transform = `translate(${SIDE + edge(Math.min(y, h)) - 26}px,${y - 26}px)`; head.current.style.opacity = locked || rip || (complete && z > h - 20) ? "0" : "1"; }
  }, [h, mode, locked, complete]);

  const rebake = useCallback(() => {
    if (!width) return;
    s.current.art = bake(seed, order.map((i) => ({ id: i.id, label: i.label, amount: currency === "VND" ? `${formatNumber(i.amount)}đ` : formatCurrency(i.amount, currency), out: i.out, at: s.current.at[i.id] ?? 0 })), width - SIDE * 2, h, density());
  }, [seed, order, currency, width, h]);

  const run = useCallback(() => {
    const st = s.current; if (st.raf) return; st.last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - st.last) / 1000), quick = still(), ease = (speed: number) => (quick ? 1 : 1 - Math.exp(-dt * speed)); st.last = now;
      let moving = false;
      if (Math.abs(st.tz - st.z) > 0.3) { const d = (st.tz - st.z) * ease(st.held ? 34 : 13), max = quick ? 1e4 : dt * 620; st.z += Math.max(-max, Math.min(max, d)); moving = true; } else st.z = st.tz;
      if (torn && st.rip < 1) { st.rip = quick ? 1 : Math.min(1, st.rip + dt / 0.55); moving = true; } else if (!torn) st.rip = 0;
      const low = mode === "stitch" ? WIDE : THREAD;
      if (Math.abs(low - st.low) > 0.4) { st.low += (low - st.low) * ease(10); moving = true; } else st.low = low;
      const glow = st.held || Math.abs(st.tz - st.z) > 2 ? 1 : 0; if (Math.abs(glow - st.glow) > 0.02) { st.glow += (glow - st.glow) * ease(7); moving = true; } else st.glow = glow;
      let shuffled = false;
      order.forEach((item, i) => { const at = st.at[item.id]; if (at === undefined || quick) { if (at !== i) { st.at[item.id] = i; shuffled = true; } } else if (at !== i) { const n = at + (i - at) * ease(14); st.at[item.id] = Math.abs(n - i) < 0.01 ? i : n; shuffled = true; } });
      if (shuffled) { rebake(); moving = true; }
      if (!st.held && !st.full && st.tz === end && st.z >= Math.min(end, h + 4) && total > 0) { st.full = true; if (mode === "seal" && complete) st.shine = quick ? 2 : 0; success(); cb.current.onFull?.(); }
      if (st.shine < 1) { st.shine += dt / 0.75; moving = true; }
      draw();
      if (moving || st.shine < 1) st.raf = requestAnimationFrame(tick); else st.raf = 0;
    };
    st.raf = requestAnimationFrame(tick);
  }, [draw, rebake, order, end, h, total, torn, mode, complete, success]);
  const restart = useCallback(() => { cancelAnimationFrame(s.current.raf); s.current.raf = 0; run(); }, [run]);

  useLayoutEffect(() => { const el = box.current!, read = () => setWidth(Math.round(el.clientWidth)); read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect(); }, []);
  useLayoutEffect(() => {
    if (!width) return; const st = s.current;
    order.forEach((i, n) => { st.at[i.id] ??= n; });
    rebake(); draw();
    if (st.fresh) { st.fresh = false; void document.fonts?.load('600 15px "Google Sans Flex Variable"').then(() => { rebake(); draw(); }).catch(() => {}); }
  }, [width, rebake, draw, order]);
  useEffect(() => { const st = s.current; if (!st.held) { st.tz = toY(value); if (st.tz !== end) st.full = false; } restart(); }, [value, toY, end, restart]);
  useEffect(() => () => cancelAnimationFrame(s.current.raf), []);

  const drag = useRef<{ y: number; z: number; moved: boolean; id: number } | null>(null);
  const set = (y: number) => {
    const st = s.current, next = toValue(y), prev = value;
    const count = (v: number) => { let n = 0, sum = 0; for (const i of inside) { sum += i.amount; if (v >= sum) n++; } return n; };
    st.tz = next >= total ? end : next === 0 ? REST : toY(next);
    if (count(next) !== count(prev)) tap();
    if (next !== prev) onChange?.(next);
    run();
  };
  const down = (e: PointerEvent) => { if (locked || !total) return; drag.current = { y: e.clientY, z: Math.min(s.current.z, TOP + inside.length * ROW), moved: false, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { const d = drag.current; if (!d) return; const dy = e.clientY - d.y; if (!d.moved && Math.abs(dy) < 6) return; if (!d.moved) { d.moved = true; s.current.held = true; s.current.full = false; } set(d.z + dy); };
  const up = (e: PointerEvent) => {
    const d = drag.current; drag.current = null; s.current.held = false; if (!d) return;
    if (!d.moved && onToggle && e.type === "pointerup") { const n = Math.floor((e.clientY - box.current!.getBoundingClientRect().top - TOP) / ROW); if (order[n]) { tap(); onToggle(order[n].id); } }
    run();
  };
  const key = (e: KeyboardEvent) => {
    if (locked) return; let sum = 0; const stops = [0, ...inside.map((i) => (sum += i.amount))];
    const next = e.key === "ArrowDown" || e.key === "ArrowRight" ? stops.find((v) => v > value) : e.key === "ArrowUp" || e.key === "ArrowLeft" ? stops.filter((v) => v < value).pop() : e.key === "End" ? total : e.key === "Home" ? 0 : undefined;
    if (next !== undefined) { e.preventDefault(); onChange?.(next); }
  };
  useImperativeHandle(ref, () => ({ fill: () => onChange?.(total) }), [onChange, total]);

  const face = "absolute left-0 top-0 size-16 border-4 border-white shadow-[0_4px_14px_rgba(10,42,40,.28)] will-change-transform";
  return (
    <div ref={box} className="relative w-full select-none" style={{ height: h + 28 }}>
      <div className={cn("absolute inset-x-0 top-0", !locked && "cursor-grab touch-none active:cursor-grabbing")} style={{ height: h }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={view} aria-hidden className="pointer-events-none absolute max-w-none" width={(width + EXTRA * 2) * density()} height={(h + 50) * density()} style={{ left: -EXTRA, top: -10, width: width + EXTRA * 2, height: h + 50, filter: "drop-shadow(0 8px 14px rgba(8,40,38,.26))" }} />
        <div ref={head} role="slider" tabIndex={locked ? -1 : 0} aria-hidden={locked} aria-label={label} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-valuetext={formatCurrency(value, currency)} onKeyDown={key}
          className="absolute left-0 top-0 flex size-[52px] items-center justify-center rounded-full border border-black/5 bg-white text-[#00716F] shadow-[0_4px_16px_rgba(0,30,30,.4)] outline-none transition-opacity duration-200 focus-visible:ring-4 focus-visible:ring-ring/60">
          <ChevronsDown size={24} strokeWidth={2.6} aria-hidden className={value === 0 && !locked ? "motion-safe:animate-bounce" : undefined} />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <Avatar ref={a as never} className={face}><AvatarImage src={left.avatar ?? undefined} alt="" /><AvatarFallback className="bg-[#F6C5C3] text-base font-bold text-[#17302E]">{getInitials(left.name)}</AvatarFallback></Avatar>
        <Avatar ref={b as never} className={face}><AvatarImage src={right.avatar ?? undefined} alt="" /><AvatarFallback className="bg-[#FFD3A3] text-base font-bold text-[#17302E]">{getInitials(right.name)}</AvatarFallback></Avatar>
      </div>
    </div>
  );
}
