import { memo, useId, useMemo } from "react";
import { INKS, LIT, randomFrom, ribbon, rosette, tearOffsets, type Ink } from "./tear";

interface TornSheetProps {
  /** Same seed, same tear and same pattern, on every screen. */
  seed: string;
  ink?: Ink;
  width: number;
  height: number;
  /** How many people hold a piece. 1 is a whole sheet: nothing is owed. */
  pieces?: number;
  /** Space between the pieces, in viewBox units. */
  gap?: number;
  tilt?: number;
  /** Cut the bottom like a till receipt, this many teeth across. */
  teeth?: number;
  quiet?: boolean;
  fit?: "slice" | "meet";
  className?: string;
}

/** A printed sheet torn between the people who share it. Decorative: the words next to it carry the meaning. */
export const TornSheet = memo(function TornSheet({ seed, ink = "teal", width: w, height: h, pieces = 2, gap = 12, tilt = 1.2, teeth = 0, quiet, fit = "slice", className }: TornSheetProps) {
  const id = useId();
  const [paper, line] = INKS[ink];
  const print = useMemo(() => {
    const r = randomFrom(`${seed}p`), big = Math.min(w * 0.3, h * 0.9);
    return { ribbons: ribbon(r, w, h * 0.22, h * 0.24, 7) + ribbon(r, w, h * 0.84, h * 0.22, 7), flowers: rosette(r, w * 0.5, h * 0.5, big, 7) + rosette(r, w * 0.09, h * 0.5, big * 0.72, 5) + rosette(r, w * 0.91, h * 0.5, big * 0.72, 5) };
  }, [seed, w, h]);
  const shapes = useMemo(() => {
    const step = Math.max(5, h / 26), amp = Math.min(9, Math.max(3, h / 16));
    const edges = Array.from({ length: pieces - 1 }, (_, i) => tearOffsets(`${seed}${i || ""}`, h, step, amp).map((o, k): [number, number] => [(w * (i + 1)) / pieces + o, Math.min(h, k * step)]));
    const rim = Math.max(1.6, Math.min(4, h / 50));
    return Array.from({ length: pieces }, (_, i) => {
      const left = edges[i - 1], right = edges[i];
      const outline = (grow: number) => {
        const wob = (k: number) => grow * (1 + 0.4 * Math.sin(k * 1.9));
        const a = left ? left.map(([x, y], k) => [x - wob(k), y]) : [[-grow, 0], [-grow, h]];
        const b = right ? right.map(([x, y], k) => [x + wob(k), y]) : [[w + grow, 0], [w + grow, h]];
        const top = -grow, bottom = h + grow;
        const fix = (list: number[][]) => list.map(([x, y], k) => [x, k === 0 ? top : k === list.length - 1 ? bottom : y]);
        const left0 = fix(a), right0 = fix(b).reverse();
        const from = left0[left0.length - 1][0], to = right0[0][0], n = Math.max(2, Math.round(teeth / pieces)), cut = h * 0.1;
        const saw = teeth ? Array.from({ length: n * 2 - 1 }, (_, k) => [from + ((to - from) * (k + 1)) / (n * 2), bottom - (k % 2 ? cut : 0)]) : [];
        if (teeth) { left0[left0.length - 1][1] = bottom - cut; right0[0][1] = bottom - cut; }
        return `M${[...left0, ...saw, ...right0].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
      };
      const middle = i - (pieces - 1) / 2;
      return { paper: outline(rim), ink: outline(0), move: `translate(${(middle * gap).toFixed(1)} 0) rotate(${(pieces === 1 ? 0 : (i % 2 ? 1 : -1) * tilt).toFixed(2)} ${((i + 0.5) * w) / pieces} 0)` };
    });
  }, [seed, w, h, pieces, gap, tilt, teeth]);
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={fit === "slice" ? "xMidYMid slice" : "xMidYMid meet"} className={className} style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`${id}lit`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={LIT[ink]} /><stop offset="1" stopColor={paper} /></linearGradient>
        {shapes.map((s, i) => <clipPath key={i} id={`${id}${i}`}><path d={s.ink} /></clipPath>)}
      </defs>
      {shapes.map((s, i) => (
        <g key={i} transform={s.move}>
          <path d={s.paper} transform="translate(0 2.5)" fill="#0A2A28" opacity={0.16} />
          <path d={s.paper} fill="#fff" />
          <g clipPath={`url(#${id}${i})`}>
            <rect x={-20} y={-20} width={w + 40} height={h + 40} fill={`url(#${id}lit)`} />
            <rect x={-20} y={-4} width={w + 40} height={h * 0.09 + 4} fill="#fff" opacity={0.16} />
            <g fill="none" stroke={line} strokeWidth={0.8}>
              <path d={print.ribbons} opacity={quiet ? 0 : 0.3} />
              {quiet ? null : <path d={print.flowers} opacity={0.4} />}
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
});

/** One letter on each half, so the tear never cuts through a letter. */
export const SplitInitials = ({ text, className = "" }: { text: string; className?: string }) => (
  <span className={`relative grid w-full text-center font-bold text-white ${text.length > 1 ? "grid-cols-2" : "grid-cols-1 pr-[50%]"} ${className}`}>
    {[...text].map((letter, i) => <span key={i}>{letter}</span>)}
  </span>
);
