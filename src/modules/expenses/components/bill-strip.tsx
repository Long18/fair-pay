import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { randomFrom } from "@/components/brand/tear";
import { formatCurrency } from "@/lib/locale-utils";
import { cn } from "@/lib/utils";
import { layoutBill, type BillPart, type BillPerson } from "./bill-layout";

const H = 72;
const TEETH = 4;
/** Room between the sheet and something that is not sewn on yet. */
const GAP = { hole: 5, held: 9 };
const STEP = 11;
const MOVE_MS = 420;
const SEW_MS = 55;

type Spot = { x: number; w: number };
type Point = readonly [x: number, y: number];

/** The same person always tears the same way, so a piece fits the hole it came from. */
function tear(seed: string): number[] {
  const random = randomFrom(seed);
  return Array.from({ length: 9 }, (_, i) => (i % 2 ? 1 : -1) * (1.5 + random() * 3.5));
}
const edge = (x: number, offsets: number[]): Point[] => offsets.map((dx, i) => [x + dx, (i / (offsets.length - 1)) * H]);
/** Torn off the roll: small teeth along the bottom. */
function teeth(from: number, to: number): Point[] {
  const count = Math.max(1, Math.round((to - from) / 9));
  return Array.from({ length: count * 2 - 1 }, (_, i) => [from + ((i + 1) / (count * 2)) * (to - from), H - (i % 2 ? 0 : TEETH)] as const);
}
const path = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Glides every part to its new place; a piece that was just paid starts from the hole it fills. */
function useSpots(parts: BillPart[], width: number) {
  const [spots, setSpots] = useState<Record<string, Spot>>({});
  const now = useRef<Record<string, Spot>>({});
  useLayoutEffect(() => {
    if (!width) return;
    const from = now.current;
    const start = (part: BillPart) => from[part.id] ?? from[`${part.id}:left`] ?? (from["others:left"] ? { x: from["others:left"].x, w: part.w } : part);
    const show = (k: number) => {
      const next = Object.fromEntries(parts.map((part) => {
        const a = start(part);
        return [part.id, { x: a.x + (part.x - a.x) * k, w: a.w + (part.w - a.w) * k }];
      }));
      now.current = next;
      setSpots(next);
    };
    if (!Object.keys(from).length || still()) return show(1);
    let raf = 0;
    const begun = performance.now();
    const tick = (time: number) => {
      const t = Math.min(1, Math.max(0, time - begun) / MOVE_MS);
      show(1 - (1 - t) ** 3);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    show(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [parts, width]);
  return spots;
}

/** Same thread as on the payment slip. `loose`: reported as paid, waiting for the payer to confirm. */
function Thread({ x, offsets, loose, fresh }: { x: number; offsets: number[]; loose: boolean; fresh: boolean }) {
  const reach = loose ? 11 : 7;
  const rows = Math.floor((H - 16) / STEP) + 1;
  return (
    <g strokeLinecap="round" className={cn(fresh && "bill-sew")}>
      {Array.from({ length: rows }, (_, i) => {
        const y = 9 + i * STEP;
        const at = (y / H) * (offsets.length - 1), low = Math.floor(at);
        const cx = x + offsets[low] + (offsets[Math.min(low + 1, offsets.length - 1)] - offsets[low]) * (at - low) - (loose ? GAP.held / 2 : 0);
        const tilt = i % 2 ? 2.5 : -2.5;
        const d = loose ? `M${cx - reach} ${y - tilt}Q${cx} ${y + 6} ${cx + reach} ${y + tilt}` : `M${cx - reach} ${y - tilt}L${cx + reach} ${y + tilt}`;
        const delay = fresh ? { animationDelay: `${MOVE_MS + i * SEW_MS}ms` } : undefined;
        return (
          <g key={i} fill="none">
            <path d={d} pathLength={1} transform="translate(0 1.2)" stroke="rgb(0 35 34 / .45)" strokeWidth={3} style={delay} />
            <path d={d} pathLength={1} stroke="#FFE3A1" strokeWidth={2} style={delay} />
          </g>
        );
      })}
    </g>
  );
}

/**
 * The bill as it stands. Whoever has paid is sewn back on; whoever has not leaves a hole with their name in it.
 * The sentence above it and the list below it say the same in words, so it is hidden from screen readers.
 */
export const BillStrip = memo(function BillStrip({ people, currency }: { people: BillPerson[]; currency: string }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const parts = useMemo(() => layoutBill(people, width), [people, width]);
  const spots = useSpots(parts, width);

  // Sew only what was paid while someone is looking, not on every visit
  const sewn = parts.filter((part) => part.kind === "sheet").map((part) => part.id).join("|");
  const before = useRef<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    if (!sewn && !width) return;
    const known = before.current?.split("|");
    before.current = sewn;
    if (known) setFresh(sewn.split("|").filter((id) => !known.includes(id)));
  }, [sewn, width]);

  const offsets = (id: string) => tear(id.replace(/:left$/, ""));
  return (
    <div ref={box} aria-hidden data-slot="bill-strip" className="relative w-full" style={{ height: H }}>
      <svg width={width} height={H} className="absolute inset-0 overflow-visible">
        {parts.map((part, i) => {
          const spot = spots[part.id];
          if (!spot) return null;
          const next = parts[i + 1];
          const gap = part.kind === "sheet" ? 0 : GAP[part.kind];
          const left: Point[] = i ? edge(spot.x + (part.kind === "sheet" ? 0 : gap / 2), offsets(part.id)) : [[1, 0], [1, H]];
          const end = spot.x + spot.w;
          const nextGap = next && next.kind !== "sheet" ? GAP[next.kind] / 2 : 0;
          const right: Point[] = next ? edge(end - nextGap, offsets(next.id)) : [[end - 1, 0], [end - 1, H]];
          const shape = path([...right, ...teeth(left[left.length - 1][0], right[right.length - 1][0]).reverse(), ...[...left].reverse()]);
          return part.kind === "hole"
            ? <path key={part.id} d={shape} fill="none" strokeWidth={1.75} strokeDasharray="5 4" strokeLinejoin="round" className="stroke-foreground/45" />
            : <path key={part.id} d={shape} className={cn(part.kind === "held" ? "bill-held" : "bill-sheet", fresh.includes(part.id) && "bill-arrive")} />;
        })}
        {parts.map((part, i) => {
          const spot = spots[part.id];
          if (!i || !spot || part.kind === "hole" || parts[i - 1].kind === "hole") return null;
          return <Thread key={`${part.id}-${fresh.includes(part.id)}`} x={spot.x} offsets={offsets(part.id)} loose={part.kind === "held"} fresh={fresh.includes(part.id)} />;
        })}
      </svg>
      {parts.map((part) => {
        const spot = spots[part.id];
        if (!spot || !part.name) return null;
        return (
          <span
            key={part.id}
            className={cn("absolute inset-y-0 flex flex-col justify-center overflow-hidden pb-1 pl-3.5 pr-2 text-[13px] leading-tight", part.kind === "sheet" && "text-white")}
            style={{ left: spot.x, width: spot.w }}
          >
            <strong className="truncate">{part.people > 1 ? t("expenses.bill.people", { count: part.people }) : part.me ? t("common.you") : part.name}</strong>
            {part.kind === "hole" ? <span className="whitespace-nowrap tabular-nums text-muted-foreground">{formatCurrency(part.amount, currency)}</span> : null}
            {part.kind === "held" ? <span className="truncate">{t("claims.waitingShort")}</span> : null}
          </span>
        );
      })}
    </div>
  );
});
