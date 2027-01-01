interface Room { left: number; right: number; top: number; bottom: number }
/** Room a whole act needs around the balloon: speech on one side, hats above, the string below. */
const WORDS = 228;
const wide = (words: Spot["words"]): Room => {
  const other = window.innerWidth < 768 ? 54 : 100;
  return { left: words < 0 ? WORDS : other, right: words < 0 ? other : WORDS, top: 50, bottom: 84 };
};
/** Room for the balloon alone; its words may pass over the page for a moment. */
const SNUG: Room = { left: 52, right: 52, top: 50, bottom: 58 };

export interface Spot {
  x: number;
  y: number;
  /** Full room, or room for the balloon only. */
  fit: "wide" | "snug";
  /** The side its words stand on: -1 left, 1 right. */
  words: -1 | 1;
}
const STEP = 16;
const ROWS_PER_FRAME = 4;
/** The page header stays clear. */
const TOP = 72;
/** Never covered, whatever the page looks like. */
const CONTROL = 'button,input,textarea,select,video,[role="tab"],[role="radio"],[role="switch"],[role="checkbox"],[data-rail-bubble]';
const NEVER = 1000;
/** Whole rows are links on a busy page: a last resort, where a button is never one. */
const LINK = 10;
const SOLID = 'a,button,input,textarea,select,label,img,svg,video,canvas,iframe,[role],[contenteditable="true"]';

const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

function hasText(el: Element, x: number, y: number) {
  const range = document.createRange();
  for (const child of el.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim()) continue;
    range.selectNodeContents(child);
    for (const r of range.getClientRects()) {
      if (x > r.left - 6 && x < r.right + 6 && y > r.top - 4 && y < r.bottom + 4) return true;
    }
  }
  return false;
}

/** Page regions carry a role too, but an empty stretch of them is still empty. */
const REGION = /^(main|region|contentinfo|banner|navigation|list|listitem|table|rowgroup|presentation|none|tabpanel|group|article|feed|status|alert|log)$/;

/** 0 for empty, 1 for something to read, more for a link, NEVER for a control. */
function weigh(x: number, y: number, ignore?: Element | null) {
  let weight = 0;
  for (const el of document.elementsFromPoint(x, y).slice(0, 8)) {
    if (ignore?.contains(el)) continue;
    if (el.closest(CONTROL)) return NEVER;
    if (el.closest("a")) { weight = LINK; continue; }
    const solid = el.closest(SOLID);
    if ((solid && !REGION.test(solid.getAttribute("role") ?? "")) || getComputedStyle(el).cursor === "pointer" || hasText(el, x, y)) weight = Math.max(weight, 1);
  }
  return weight;
}

/** True while nothing new to read or press has moved under the balloon. */
export function stillFree({ x, y, fit, words }: Spot, ignore?: Element | null) {
  const room = fit === "wide" ? wide(words) : SNUG;
  const limit = fit === "wide" ? 1 : NEVER;
  const right = Math.min(window.innerWidth - 4, x + room.right);
  for (let py = y - room.top + 6; py < y + room.bottom; py += 22) {
    for (let px = Math.max(4, x - room.left); px < right; px += 22) if (weigh(px, py, ignore) >= limit) return false;
  }
  return true;
}

/** From `from`, each stop a random one of those far from the stop before. */
export function route<P extends { x: number; y: number }>(places: P[], from: { x: number; y: number }, count: number): P[] {
  const left = [...places];
  const stops: P[] = [];
  let last = from;
  while (left.length && stops.length < count) {
    left.sort((a, b) => Math.hypot(b.x - last.x, b.y - last.y) - Math.hypot(a.x - last.x, a.y - last.y));
    const [next] = left.splice(Math.floor(Math.random() * Math.ceil(left.length / 2)), 1);
    stops.push(next);
    last = next;
  }
  return stops;
}

/** Up to `count` places all over the screen, one per part of it. Spread over frames so scrolling stays smooth. */
export async function findSpots(from: { x: number; y: number }, count: number, cancelled: () => boolean): Promise<Spot[]> {
  const cols = Math.floor(window.innerWidth / STEP);
  const rows = Math.floor((window.innerHeight - TOP) / STEP);
  // Summed table: how much weight lies above and left of each point
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (let r = 0; r < rows; r++) {
    if (r % ROWS_PER_FRAME === 0) {
      await frame();
      if (cancelled()) return [];
    }
    let line = 0;
    for (let c = 0; c < cols; c++) {
      line += weigh(c * STEP + STEP / 2, TOP + r * STEP + STEP / 2);
      sum[(r + 1) * (cols + 1) + c + 1] = sum[r * (cols + 1) + c + 1] + line;
    }
  }
  const at = (r: number, c: number) => sum[r * (cols + 1) + c];
  const across = window.innerWidth < 768 ? 2 : 4;
  const parts = new Map<number, { spot: Spot; cost: number; ties: number }>();
  const search = (fit: Spot["fit"], words: Spot["words"]) => {
    const room = fit === "wide" ? wide(words) : SNUG;
    const w = Math.ceil((room.left + room.right) / STEP);
    const h = Math.ceil((room.top + room.bottom) / STEP);
    for (let r = 0; r + h <= rows; r++) {
      for (let c = 0; c + w <= cols; c++) {
        const weight = at(r + h, c + w) - at(r, c + w) - at(r + h, c) + at(r, c);
        if (weight >= (fit === "wide" ? 1 : NEVER)) continue;
        const cost = fit === "wide" ? 0 : 1 + weight;
        const x = c * STEP + room.left, y = TOP + r * STEP + room.top;
        const part = Math.floor((x / window.innerWidth) * across) + across * Math.floor(((y - TOP) / (window.innerHeight - TOP)) * 3);
        const best = parts.get(part);
        if (best && best.cost < cost) continue;
        const ties = best?.cost === cost ? best.ties + 1 : 1;
        // Any of the equally good places, not always the first
        if (best && ties > 1 && Math.random() * ties >= 1) best.ties = ties;
        else parts.set(part, { spot: { x, y, fit, words }, cost, ties });
      }
    }
  };
  search("wide", -1);
  search("wide", 1);
  search("snug", window.innerWidth / 2 > from.x ? 1 : -1);
  const found = [...parts.values()];
  const clear = found.filter(({ cost }) => cost <= 1);
  return route((clear.length >= count ? clear : found).map(({ spot }) => spot), from, count);
}
