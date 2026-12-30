/** Draws the slip: one printed sheet, torn down the middle along an edge that is always the same for the same pair. */
export interface SlipRow { id: string; label: string; amount: string; out?: boolean }
export const ROW = 44, TOP = 46, FOOT = 62, GUTTER = 27;
const PAPER = "#00716F", LINE_A = "#8FF0D8", LINE_B = "#7FD0F0", FONT = '"Google Sans Flex Variable", system-ui, sans-serif';

function randomFrom(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
export const slipHeight = (rows: number) => TOP + rows * ROW + FOOT;

export function tearEdge(seed: string, width: number, height: number) {
  const random = randomFrom(seed), step = 7, points: number[] = []; let drift = 0;
  const lean = (random() - 0.5) * 12;
  for (let y = 0; y <= height + step; y += step) { drift = drift * 0.62 + (random() - 0.5) * 9; points.push(width / 2 + lean * (y / height - 0.5) + drift); }
  return (y: number) => { const i = Math.max(0, Math.min(points.length - 2, Math.floor(y / step))), f = Math.max(0, Math.min(1, y / step - i)); return points[i] + (points[i + 1] - points[i]) * f; };
}

const canvas = (w: number, h: number, scale: number) => { const el = document.createElement("canvas"); el.width = Math.round(w * scale); el.height = Math.round(h * scale); const g = el.getContext("2d")!; g.scale(scale, scale); return [el, g] as const; };

function print(seed: string, w: number, h: number, scale: number) {
  const [el, g] = canvas(w, h, scale), random = randomFrom(`${seed}p`), TAU = Math.PI * 2;
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(0, 0, w, h, 5); g.fill();
  g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 2); g.clip(); g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
  const ink = g.createLinearGradient(0, 0, w, h * 0.4); ink.addColorStop(0, LINE_A); ink.addColorStop(0.5, LINE_B); ink.addColorStop(1, LINE_A);
  g.strokeStyle = ink; g.lineWidth = 0.8;
  const ribbon = (y: number, amp: number, count: number) => {
    const slow = 2 + Math.floor(random() * 2), fast = slow + 2 + Math.floor(random() * 3), phase = random() * TAU;
    for (let i = 0; i < count; i++) { g.beginPath(); for (let x = -4; x <= w + 4; x += 4) { const u = (x / w) * TAU; g.lineTo(x, y + amp * (0.55 + 0.45 * Math.cos((u * slow) / 2 + phase)) * Math.sin(u * fast * 0.6 + (i / count) * TAU) + amp * 0.35 * Math.sin(u * slow + phase)); } g.stroke(); }
  };
  const rosette = (cx: number, cy: number, radius: number, turns: number) => {
    const petals = 7 + Math.floor(random() * 6), depth = 0.13 + random() * 0.1;
    for (let i = 0; i < turns; i++) for (const side of [1, -1]) {
      const size = radius * (1 - (0.62 * i) / turns), phase = ((side * (i + 0.5)) / turns) * Math.PI * 0.9; g.beginPath();
      for (let s = 0; s < petals * 16; s++) { const a = (s / (petals * 16)) * TAU, r = size * (1 - depth + depth * Math.cos(petals * a + phase)); g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
      g.closePath(); g.stroke();
    }
  };
  g.globalAlpha = 0.3; ribbon(26, 24, 8); ribbon(h - 26, 26, 8);
  g.globalAlpha = 0.36; rosette(w / 2, h * 0.52, Math.min(w * 0.36, h * 0.46), 7); rosette(8, h * 0.5, 62, 5); rosette(w - 8, h * 0.5, 62, 5);
  return el;
}

function clip(g: CanvasRenderingContext2D, text: string, max: number) {
  if (g.measureText(text).width <= max) return text;
  let s = text; while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1); return `${s.trimEnd()}…`;
}

export interface Baked { whole: HTMLCanvasElement; left: HTMLCanvasElement; right: HTMLCanvasElement; edge: (y: number) => number; scale: number; w: number; h: number }
const prints = new Map<string, HTMLCanvasElement>();

/** `at` is the row's place, a fraction while rows are moving. */
export function bake(seed: string, rows: (SlipRow & { at: number })[], w: number, h: number, scale: number): Baked {
  const key = `${seed}|${w}|${h}|${scale}`;
  if (!prints.has(key)) { if (prints.size > 6) prints.clear(); prints.set(key, print(seed, w, h, scale)); }
  const edge = tearEdge(seed, w, h), [whole, g] = canvas(w, h, scale);
  g.drawImage(prints.get(key)!, 0, 0, w, h);
  g.textBaseline = "middle"; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,60,58,.9)"; g.shadowBlur = 5 * scale;
  for (const row of rows) {
    const y = TOP + (row.at + 0.5) * ROW;
    g.globalAlpha = row.out ? 0.42 : 1;
    const room = w / 2 - GUTTER - 12;
    let size = 16; do g.font = `600 ${size}px ${FONT}`; while (g.measureText(row.label).width > room && (size -= 0.5) > 13);
    g.textAlign = "right"; g.fillText(clip(g, row.label, room), w / 2 - GUTTER, y);
    g.font = `700 17px ${FONT}`; g.textAlign = "left"; g.fillText(row.amount, w / 2 + GUTTER, y);
  }
  const half = (side: 1 | -1) => {
    const [el, p] = canvas(w, h, scale);
    const cut = (rim: number) => { p.beginPath(); p.moveTo(side < 0 ? 0 : w, 0); for (let y = 0, i = 0; y <= h + 3; y += 3, i++) p.lineTo(edge(y) - side * rim * (0.62 + 0.38 * Math.sin(i * 1.3) * Math.cos(i * 0.47)), y); p.lineTo(side < 0 ? 0 : w, h); p.closePath(); };
    p.save(); p.beginPath(); p.roundRect(0, 0, w, h, 5); p.clip(); cut(5); p.fillStyle = "#fff"; p.fill(); p.restore();
    p.save(); cut(0); p.clip(); p.drawImage(whole, 0, 0, w, h); p.restore();
    return el;
  };
  return { whole, left: half(-1), right: half(1), edge, scale, w, h };
}
