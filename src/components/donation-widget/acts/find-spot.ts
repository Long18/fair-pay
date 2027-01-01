interface Room { left: number; right: number; top: number; bottom: number }
const WORDS = 228;
/** Room a whole act needs around the balloon: speech on the left, hats above, the string below. */
const wide = (): Room => ({ left: WORDS, right: window.innerWidth < 768 ? 54 : 100, top: 50, bottom: 84 });
/** Room for the balloon alone; its words may pass over the page for a moment. */
const SNUG: Room = { left: 52, right: 52, top: 50, bottom: 58 };

export interface Spot {
  x: number;
  y: number;
  /** Full room, room for the balloon only, or over a list that fills the screen. */
  fit: "wide" | "snug" | "over";
}
const STEP = 12;
const ROWS_PER_FRAME = 6;
/** Never covered, whatever the page looks like. */
const CONTROL = 'a,button,input,textarea,select,video,[role="tab"],[role="radio"],[role="switch"],[role="checkbox"],[data-rail-bubble]';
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

/** 0 for empty, 1 for something to read or a row to press, 1000 for a control. */
function weigh(x: number, y: number, ignore?: Element | null) {
  let weight = 0;
  for (const el of document.elementsFromPoint(x, y).slice(0, 8)) {
    if (ignore?.contains(el)) continue;
    if (el.closest(CONTROL)) return 1000;
    const solid = el.closest(SOLID);
    if ((solid && !REGION.test(solid.getAttribute("role") ?? "")) || getComputedStyle(el).cursor === "pointer" || hasText(el, x, y)) weight = 1;
  }
  return weight;
}

/** True while nothing new to read or press has moved under the balloon. */
export function stillFree({ x, y, fit }: Spot, ignore?: Element | null) {
  const room = fit === "wide" ? wide() : SNUG;
  const limit = fit === "wide" ? 1 : 1000;
  const right = Math.min(window.innerWidth - 4, x + room.right);
  for (let py = y - room.top + 6; py < y + room.bottom; py += 22) {
    for (let px = Math.max(4, x - room.left); px < right; px += 22) if (weigh(px, py, ignore) >= limit) return false;
  }
  return true;
}

/** The best part of the screen near `from`, or null when controls are everywhere. Spread over frames so scrolling stays smooth. */
export async function findSpot(from: { x: number; y: number }, cancelled: () => boolean): Promise<Spot | null> {
  const width = Math.min(window.innerWidth, 1000);
  const height = Math.min(window.innerHeight - 72, 620);
  const x0 = window.innerWidth - width;
  const y0 = window.innerHeight - height;
  const cols = Math.floor(width / STEP);
  const rows = Math.floor(height / STEP);
  // Summed table: how much weight lies above and left of each point
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (let r = 0; r < rows; r++) {
    if (r % ROWS_PER_FRAME === 0) {
      await frame();
      if (cancelled()) return null;
    }
    let line = 0;
    for (let c = 0; c < cols; c++) {
      line += weigh(x0 + c * STEP + STEP / 2, y0 + r * STEP + STEP / 2);
      sum[(r + 1) * (cols + 1) + c + 1] = sum[r * (cols + 1) + c + 1] + line;
    }
  }
  const search = (fit: Spot["fit"], limit: number): Spot | null => {
    const room = fit === "wide" ? wide() : SNUG;
    const w = Math.ceil((room.left + room.right) / STEP);
    const h = Math.ceil((room.top + room.bottom) / STEP);
    const at = (r: number, c: number) => sum[r * (cols + 1) + c];
    let best: Spot | null = null;
    let least = limit;
    let nearest = Infinity;
    for (let r = 0; r + h <= rows; r++) {
      for (let c = 0; c + w <= cols; c++) {
        const weight = at(r + h, c + w) - at(r, c + w) - at(r + h, c) + at(r, c);
        if (weight > least) continue;
        const x = x0 + c * STEP + room.left, y = y0 + r * STEP + room.top;
        // The words stand to its left
        if (x < WORDS) continue;
        const far = Math.hypot(x - from.x, y - from.y);
        if (weight < least || far < nearest) { least = weight; nearest = far; best = { x, y, fit }; }
      }
    }
    return best;
  };
  return search("wide", 0) ?? search("snug", 0) ?? search("over", 999);
}
