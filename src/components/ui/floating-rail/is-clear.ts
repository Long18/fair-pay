const CONTROL = 'a,button,input,textarea,select,label,img,svg,video,[role="button"],[role="tab"],[role="row"],[contenteditable="true"]';

function textAt(el: Element, x: number, y: number) {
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

/** True when the page has nothing to read or press under `rect`. */
export function isClear(rect: DOMRect, ignore: Element, step = 14): boolean {
  for (let y = rect.top + 4; y < rect.bottom; y += step) {
    for (let x = rect.left + 4; x < Math.min(rect.right, window.innerWidth); x += step) {
      const el = document.elementsFromPoint(x, y).find((e) => !ignore.contains(e));
      if (el && (el.closest(CONTROL) || getComputedStyle(el).cursor === "pointer" || textAt(el, x, y))) return false;
    }
  }
  return true;
}
