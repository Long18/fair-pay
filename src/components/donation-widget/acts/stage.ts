import { Z_FLOATING } from "@/lib/floating-tokens";
import type { Act, Actor } from "./acts";
import { FLYING, HANGING, LINKS, PARACHUTE, WORN, type Lang, type Point } from "./art";
import { stillFree, type Spot } from "./find-spot";
import "./stage.css";

interface Spring { at: number; speed: number; to: number; pull: number; drag: number }
const spring = (at: number, pull = 90, drag = 13): Spring => ({ at, speed: 0, to: at, pull, drag });

/** Thrown through an act when it is called off. */
const CALLED_OFF = Symbol("called off");
const KNOT = 45;
/** The balloon is drawn at 96px and sits in the column at this share of it. */
export const RESTING_SIZE = 0.6;
const PULL_TO_POP = 46;
const BITS = ["#F4602F", "#FF9C78", "#F98A62", "#fff", "#3CCBA4", "#F8B023"];

export interface StageOptions {
  photo: string | null;
  lang: Lang;
  /** Centre of the resting bubble. */
  home: () => { x: number; y: number };
  onPress: () => void;
  onFlick: () => void;
}

/**
 * Plays one act at a time in a layer above the page. Plain DOM and one frame loop: dozens of moving
 * parts a frame would be wasted work for React. Nothing here exists while the balloon rests.
 */
export class BalloonStage {
  private root = document.createElement("div");
  private line: SVGPathElement;
  private body: HTMLElement;
  private worn: SVGElement;
  private thing: HTMLElement;
  private words: HTMLElement;

  private x: Spring; private y: Spring;
  private tilt = spring(-12, 110, 10);
  private scale = spring(RESTING_SIZE, 170, 13);
  private flat = spring(1, 260, 11);
  private length = spring(10, 50, 9);

  private links: { x: number; y: number; px: number; py: number }[] = [];
  private spot: Spot;
  private shape: Point[] | ((t: number) => Point[]) | null = null;
  private led: (() => Point) | null = null;
  private pulled: Point | null = null;
  private dragged: { x: number; y: number; fromX: number; fromY: number; moved: boolean } | null = null;
  private mouse: Point | null = null;
  private trembling = 0;
  private lean = 0;
  private time = 0;
  private frameId = 0;
  private lastFrame = 0;
  private lastCheck = 0;
  private performing = false;
  private closed = false;
  private called = false;
  private limp = false;
  private drifting = false;
  /** Something came up under this spot: on to the next one. */
  private blocked = false;

  constructor(private options: StageOptions) {
    const home = options.home();
    this.spot = { ...home, fit: "wide", words: -1 };
    this.x = spring(home.x);
    this.y = spring(home.y);
    const { root } = this;
    root.className = "balloon-stage print:hidden";
    root.setAttribute("aria-hidden", "true");
    root.dataset.balloonStage = "";
    root.style.zIndex = String(Z_FLOATING.pill);
    root.innerHTML =
      '<svg class="balloon-string"><path fill="none" stroke="#B92F0E" stroke-width="2.6" stroke-linecap="round"/></svg>' +
      '<div class="balloon-thing"><svg viewBox="-26 -26 52 52"></svg></div>' +
      '<div class="balloon-body"><img alt="" draggable="false"><svg viewBox="0 0 320 320"></svg></div>' +
      '<div class="balloon-words"></div>';
    this.line = root.querySelector(".balloon-string path")!;
    this.thing = root.querySelector(".balloon-thing")!;
    this.body = root.querySelector(".balloon-body")!;
    this.worn = this.body.querySelector("svg")!;
    this.words = root.querySelector(".balloon-words")!;
    this.body.querySelector("img")!.src = `/assets/brand/bubble/${options.photo ? "balloon" : "heart-open"}.webp`;
    if (options.photo) this.worn.before(picture(options.photo, "balloon-photo"));
    this.listen();
    document.body.append(root);
    this.place();
    this.lastFrame = performance.now();
    this.frameId = requestAnimationFrame(this.loop);
  }

  /** Wanders from spot to spot with a new act at each, then comes home. Resolves when the balloon is back or gone. */
  async play(nextAct: () => Act, spots: Spot[]) {
    this.performing = true;
    for (const spot of spots) {
      if (this.called || this.closed) break;
      this.calm();
      this.blocked = false;
      this.spot = spot;
      this.scale.to = 1; this.tilt.to = 0; this.length.to = 14;
      try {
        await this.drift();
        await nextAct().play(this.actor());
      } catch (reason) {
        if (reason !== CALLED_OFF) throw reason;
      }
    }
    if (!this.closed) await this.goHome();
  }

  /** An unhurried flight to the spot. It falls behind sideways, so the way there is an arc. */
  private async drift() {
    const { x, y, spot } = this;
    const before = [x.pull, x.drag];
    this.go(spot.x, spot.y);
    x.pull = 7; x.drag = 4.8; y.pull = 12; y.drag = 5.4;
    this.drifting = true;
    try {
      const until = this.time + 3;
      while (this.time < until && Math.hypot(x.at - spot.x, y.at - spot.y) > 14) await this.pause(0.05);
    } finally {
      this.drifting = false;
      [x.pull, x.drag] = [y.pull, y.drag] = before;
    }
  }

  /** Calls the act off; `play` then brings the balloon home. */
  leave() { this.called = true; }

  /** Bursts, calls `onBurst`, and lets the picture float down to `seat` under a receipt. */
  async pop(seat: () => DOMRect | undefined, onBurst: () => void) {
    this.called = true;
    this.closed = true;
    const wait = (s: number) => new Promise((done) => setTimeout(done, s * 1000));
    this.hush(); this.letGo(); this.body.style.opacity = "1"; this.trembling = 0;
    this.body.style.pointerEvents = "none";
    if (this.limp) for (const size of [0.9, 1.04, 1.18]) { this.scale.to = size; this.flat.to = 1; this.flat.speed = 3; await wait(0.19); }
    this.scale.to = 1.38; this.trembling = 1.4;
    await wait(0.26);
    const from = { x: this.x.at, y: this.y.at };
    cancelAnimationFrame(this.frameId);
    for (const el of [this.body, this.thing, this.line.ownerSVGElement!]) el.remove();
    this.confetti(from.x, from.y, 26);
    onBurst();
    await this.fall(from, seat);
    this.destroy();
  }

  destroy() {
    this.closed = true;
    this.called = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener("pointermove", this.onMove);
    this.root.remove();
  }

  /* ---------- acting ---------- */

  private async pause(seconds: number) {
    const until = this.time + seconds;
    while (this.time < until) {
      await new Promise((done) => setTimeout(done, Math.min(60, Math.max(8, (until - this.time) * 1000))));
      if (this.called || this.closed || this.blocked) throw CALLED_OFF;
      // Someone is holding the string: the act waits for them
      if (this.pulled) { await this.released(); throw CALLED_OFF; }
    }
  }

  private async released() {
    while (this.pulled && !this.closed) await new Promise((done) => setTimeout(done, 60));
    if (this.closed) return;
    this.go(this.spot.x, this.spot.y); this.length.to = 14;
    this.say(this.options.lang === "vi" ? "Hú hồn…" : "Phew…");
    for (let i = 0; i < 20 && !this.closed && !this.called; i++) await new Promise((done) => setTimeout(done, 100));
  }

  private async goHome() {
    this.performing = false;
    this.calm();
    const home = this.options.home();
    this.scale.to = RESTING_SIZE; this.tilt.to = -12; this.length.to = 10;
    this.go(home.x, home.y);
    for (let i = 0; i < 30 && !this.closed; i++) {
      await new Promise((done) => setTimeout(done, 40));
      if (Math.hypot(this.x.at - home.x, this.y.at - home.y) < 4) break;
    }
    if (!this.closed) this.destroy();
  }

  /** Drops everything the last act left on it. */
  private calm() {
    this.hush(); this.letGo(); this.hang(null); this.worn.innerHTML = "";
    this.trembling = 0; this.body.style.opacity = "1"; this.tilt.pull = 110; this.flat.to = 1; this.limp = false;
  }

  private go(x: number, y: number) { this.x.to = x; this.y.to = y; }
  private letGo() { this.shape = null; this.led = null; }
  private hush() { delete this.words.dataset.on; }
  private say(line: string) { this.words.textContent = line; this.words.dataset.on = ""; }
  private hang(markup: string | null) {
    this.thing.style.visibility = markup ? "visible" : "hidden";
    this.thing.firstElementChild!.innerHTML = markup ? `<g class="balloon-pop">${markup}</g>` : "";
  }

  private actor(): Actor {
    const phone = window.innerWidth < 768;
    const reach = this.spot.fit !== "wide" ? 0.3 : phone ? 0.62 : 1;
    const raise = () => { this.spot = { ...this.spot, y: this.spot.y - 14 }; this.go(this.spot.x, this.spot.y); raised = true; };
    let raised = false;
    // Away from its words there is little room
    const { words } = this.spot;
    const sideways = (dx: number) => {
      const away = Math.min(-words * dx * reach, phone ? (this.worn.innerHTML ? 2 : 50) : 100);
      return Math.max(52, Math.min(window.innerWidth - 52, this.spot.x - words * away));
    };
    const actor: Actor = {
      side: Math.random() < 0.5 ? -1 : 1,
      wait: (seconds) => this.pause(seconds),
      say: (vi, en) => { const lines = this.options.lang === "vi" ? vi : en; this.say(lines[Math.floor(Math.random() * lines.length)]); },
      hush: () => this.hush(),
      move: (dx, dy) => this.go(sideways(dx), this.spot.y + dy),
      turn: (degrees) => { this.tilt.to = degrees; },
      size: (scale) => { this.scale.to = scale; },
      stretch: (amount) => { this.flat.to = amount; },
      string: (length) => { this.length.to = length; },
      shake: (pixels) => { this.trembling = pixels; },
      fade: (opacity) => { this.body.style.opacity = String(opacity); },
      bounce: () => { this.flat.to = 1; this.flat.speed = 4; },
      hang: (what) => { if (!raised) raise(); if (!this.shape) this.length.to = 14; this.hang(HANGING[what](this.options.lang)); },
      wear: (what) => { this.worn.innerHTML = `<g class="balloon-pop">${WORN[what]}</g>`; },
      draw: (shape) => { if (!raised) raise(); this.shape = shape; },
      lead: (end) => { const start = this.time; this.led = () => end(this.time - start, this.knot()); },
      relax: () => { this.letGo(); this.length.to = 14; },
      tug: (pixels = 16) => { const end = this.links.at(-1); if (end && !this.shape) end.x += pixels * 0.6; },
      shakeHead: async () => { for (const angle of [-9, 9, -9, 9, 0]) { this.tilt.to = angle; await this.pause(0.17); } },
      untilNear: async (min, max) => {
        await this.pause(min);
        const until = this.time + max;
        while (this.time < until && window.matchMedia("(hover: hover)").matches && this.mouseDistance() > 120) await this.pause(0.06);
      },
      somersault: async () => {
        const turn = 360 * actor.side;
        this.tilt.pull = 60; this.tilt.to = turn; await this.pause(0.75);
        this.tilt.at -= turn; this.tilt.to = 0; this.tilt.pull = 110;
      },
      reappear: (dx) => { const x = sideways(dx); this.spot = { ...this.spot, x }; this.x.at = this.x.to = x; this.links = []; },
      deflate: async () => {
        const { x, y } = this.spot;
        let turn = 0;
        this.tilt.pull = 300; this.length.at = this.length.to = 3; this.flat.to = 0.86;
        for (const [dx, dy, size] of [[-70, -10, 0.92], [-150, 14, 0.84], [-96, 26, 0.76], [-20, -8, 0.7], [-54, 10, 0.64]]) {
          this.go(x - words * dx * reach, y + dy * reach); this.scale.to = size;
          if (size > 0.7) turn -= 180;
          this.tilt.to = turn; await this.pause(0.3);
        }
        this.tilt.at -= turn; this.tilt.to = 8; this.tilt.pull = 110; this.flat.to = 0.7; this.scale.to = 0.74;
        this.spot = { ...this.spot, x: x + words * 30 * reach, y: y + 16 }; this.go(this.spot.x, this.spot.y);
        await this.pause(0.5); this.limp = true;
      },
      fly: (what, { x = 0, y = 0, dx = 0, dy = 0, seconds = 1, linger = false } = {}) =>
        this.fly(FLYING[what], this.x.at + x, this.y.at + y, dx * (reach + 1) / 2, dy, seconds, linger),
      cloudOfDust: () => { for (let i = 0; i < 7; i++) actor.fly("puff", { dx: Math.cos(i * 0.9) * 42, dy: Math.sin(i * 0.9) * 30, seconds: 0.7 }); },
      confetti: (pieces) => this.confetti(this.x.at, this.y.at - 20, pieces),
      pose: async (seconds = 3.4) => {
        if (!this.shape && !this.led) { this.tilt.to = 0; this.scale.to = 1; this.flat.to = 1; }
        await this.pause(seconds);
      },
    };
    return actor;
  }

  /* ---------- drawing ---------- */

  private bob = () => (this.performing ? Math.sin(this.time * 1.9) * (this.drifting ? 9 : 3.5) : 0);
  private knot(): Point {
    const angle = ((this.tilt.at + this.lean) * Math.PI) / 180;
    const down = KNOT * this.scale.at * this.flat.at;
    return [this.x.at - Math.sin(angle) * down, this.y.at + this.bob() + Math.cos(angle) * down];
  }
  private mouseDistance = () => (this.mouse ? Math.hypot(this.mouse[0] - this.x.at, this.mouse[1] - this.y.at) : Infinity);

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;
    const near = this.performing && this.mouse && this.mouseDistance() < 190;
    const lean = near ? Math.max(-14, Math.min(14, (this.mouse![0] - this.x.at) * 0.12)) : 0;
    this.lean += (lean - this.lean) * Math.min(1, dt * 7);
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const springs = [this.tilt, this.scale, this.flat, this.length, ...(this.dragged ? [] : [this.x, this.y])];
    for (let i = 0; i < steps; i++) {
      for (const s of springs) { s.speed += ((s.to - s.at) * s.pull - s.speed * s.drag) * (dt / steps); s.at += s.speed * (dt / steps); }
    }
    this.place();
    this.swing(dt);
    if (this.performing && !this.pulled && !this.dragged && !this.drifting && now - this.lastCheck > 700) {
      this.lastCheck = now;
      // The page changed under it: a list finished loading, a toast came up
      if (!stillFree(this.spot, this.root)) this.blocked = true;
    }
    this.frameId = requestAnimationFrame(this.loop);
  };

  private place() {
    const rush = Math.min(0.16, Math.abs(this.x.speed) / 5000);
    const tilt = Math.max(-26, Math.min(26, this.x.speed * 0.035));
    const shake = this.trembling ? Math.sin(this.time * 46) * this.trembling : 0;
    const { at: size } = this.scale;
    const { at: flat } = this.flat;
    this.body.style.transform = `translate(${this.x.at + shake}px,${this.y.at + this.bob()}px) rotate(${this.tilt.at + tilt + this.lean}deg) scale(${size * (2 - flat) * (1 + rush)},${size * flat * (1 - rush)})`;
    if ("on" in this.words.dataset) {
      const { offsetWidth: w, offsetHeight: h } = this.words;
      const gap = 46 * size + 8;
      const x = this.x.at;
      const fits = (side: number) => (side < 0 ? x - gap - w > 10 : x + gap + w < window.innerWidth - 10);
      const side = [this.spot.words, -this.spot.words].find(fits);
      // No room beside it on a narrow screen: above it
      const left = side ? (side < 0 ? x - gap - w : x + gap) : Math.max(10, Math.min(window.innerWidth - 10 - w, x - w / 2));
      this.words.dataset.side = side === 1 ? "right" : "left";
      this.words.style.transform = `translate(${left}px,${side ? this.y.at - h / 2 + 4 : this.y.at - 62 * size - h}px)`;
    }
  }

  private swing(dt: number) {
    const knot = this.knot();
    const gap = this.length.at / (LINKS - 1);
    if (!this.links.length) this.links = Array.from({ length: LINKS }, (_, i) => ({ x: knot[0], y: knot[1] + i * gap, px: knot[0], py: knot[1] + i * gap }));
    const { links } = this;
    const end = links[LINKS - 1];
    if (this.shape) {
      const points = typeof this.shape === "function" ? this.shape(this.time) : this.shape;
      const ease = Math.min(1, dt * 9);
      links.forEach((link, i) => {
        link.x += (knot[0] + points[i][0] - link.x) * ease; link.y += (knot[1] + points[i][1] - link.y) * ease;
        link.px = link.x; link.py = link.y;
      });
    } else {
      for (const link of links) {
        const vx = (link.x - link.px) * 0.97, vy = (link.y - link.py) * 0.97;
        link.px = link.x; link.py = link.y; link.x += vx; link.y += vy + 900 * dt * dt;
      }
      const held = this.pulled ?? this.led?.();
      for (let pass = 0; pass < 14; pass++) {
        links[0].x = knot[0]; links[0].y = knot[1];
        if (held) { end.x = held[0]; end.y = held[1]; }
        for (let i = 1; i < LINKS; i++) {
          const a = links[i - 1], b = links[i];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, off = (d - gap) / d / 2;
          if (i > 1) { a.x += dx * off; a.y += dy * off; }
          b.x -= dx * off * (i > 1 ? 1 : 2); b.y -= dy * off * (i > 1 ? 1 : 2);
        }
      }
    }
    const n = (v: number) => v.toFixed(1);
    let d = `M${n(links[0].x)} ${n(links[0].y)}`;
    for (let i = 1; i < LINKS - 1; i++) d += `Q${n(links[i].x)} ${n(links[i].y)} ${n((links[i].x + links[i + 1].x) / 2)} ${n((links[i].y + links[i + 1].y) / 2)}`;
    this.line.setAttribute("d", `${d}L${n(end.x)} ${n(end.y)}`);
    const above = links[LINKS - 4];
    const angle = this.shape ? 0 : Math.atan2(above.x - end.x, end.y - above.y) * 40;
    this.thing.style.transform = `translate(${end.x}px,${end.y}px) rotate(${angle}deg)`;
    if (this.pulled) {
      const pull = Math.hypot(this.pulled[0] - knot[0], this.pulled[1] - knot[1]) - this.length.at;
      this.y.to = this.spot.y + Math.min(14, Math.max(0, pull) * 0.25);
      if (pull > PULL_TO_POP) { this.pulled = null; this.press(); }
    }
  }

  private fly(markup: string, x: number, y: number, dx: number, dy: number, seconds: number, linger: boolean) {
    const bit = document.createElement("i");
    bit.className = "balloon-bit not-italic";
    bit.innerHTML = markup;
    this.root.append(bit);
    const at = (share: number, size: number) => `translate(${x + dx * share}px,${y + dy * share}px) translate(-50%,-50%) scale(${size})`;
    bit.animate([
      { transform: at(0, 0.3), opacity: 0 },
      { transform: at(linger ? 0.8 : 0.25, 1), opacity: 1, offset: 0.16 },
      { transform: at(0.9, 1), opacity: 1, offset: 0.8 },
      { transform: at(1, 0.8), opacity: 0 },
    ], { duration: seconds * 1000, easing: "ease-out", fill: "both" }).onfinish = () => bit.remove();
  }

  private confetti(x: number, y: number, pieces: number) {
    for (let i = 0; i < pieces; i++) {
      const bit = document.createElement("i");
      const size = 8 + Math.random() * 13;
      bit.style.cssText = `width:${size}px;height:${size * 1.25}px;background:${BITS[i % BITS.length]};border-radius:3px;clip-path:polygon(0 0,100% 0,100% 82%,75% 100%,50% 82%,25% 100%,0 82%)`;
      this.root.append(bit);
      const angle = Math.random() * Math.PI * 2, far = 50 + Math.random() * 110;
      const dx = Math.cos(angle) * far, dy = Math.sin(angle) * far - 40;
      bit.animate([
        { transform: `translate(${x}px,${y}px) scale(.4)` },
        { transform: `translate(${x + dx}px,${y + dy}px) rotate(${Math.random() * 300}deg)`, offset: 0.35, easing: "ease-in" },
        { transform: `translate(${x + dx * 1.3}px,${y + dy + 190}px) rotate(${Math.random() * 700}deg)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 500, easing: "cubic-bezier(.1,.8,.4,1)", fill: "forwards" }).onfinish = () => bit.remove();
    }
  }

  /** Up in an arc, then down under the receipt. The seat is read every frame because the panel is still sliding in. */
  private fall(from: { x: number; y: number }, seat: () => DOMRect | undefined) {
    this.root.style.zIndex = "60";
    const el = document.createElement("div");
    el.className = "balloon-fall";
    el.innerHTML = `<svg viewBox="0 0 320 320">${PARACHUTE}</svg><span></span>`;
    el.querySelector("span")!.append(picture(this.options.photo ?? "/assets/brand/bubble/heart-happy.webp", this.options.photo ? "size-full rounded-full border-4 border-[#F4602F] object-cover" : "size-full object-contain"));
    const chute = el.querySelector("svg")!;
    chute.style.visibility = "hidden";
    this.root.append(el);
    let { x, y } = from, t = 0, last = performance.now();
    let sat: DOMRect | undefined;
    return new Promise<void>((landed) => {
      const step = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now; t += dt;
        const r = seat();
        // Closed on the way down, or never opened
        if (!el.isConnected || (!r && (sat || t > 1.5))) { landed(); return; }
        sat = r ?? sat;
        const sx = sat ? sat.left + sat.width / 2 : x, sy = sat ? sat.top + sat.height / 2 - 16.5 : window.innerHeight / 2;
        // A panel near the top edge: it goes out of sight first, then floats back in
        const top = sy - 170;
        if (t < 0.6) {
          const u = 1 - (1 - t / 0.6) ** 3;
          x = from.x + (sx - from.x) * 0.55 * u; y = from.y + (top - from.y) * u;
        } else {
          chute.style.visibility = "visible";
          x += (sx - x) * Math.min(1, dt * 4); y += 190 * dt;
          if (y >= sy) { landed(); return; }
        }
        el.style.transform = `translate(${x}px,${y}px) rotate(${Math.sin(t * 5) * 8}deg)`;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /* ---------- hands ---------- */

  private press() { if (!this.closed) this.options.onPress(); }
  private onMove = (e: PointerEvent) => {
    this.mouse = [e.clientX, e.clientY];
    if (this.pulled) this.pulled = this.mouse;
    const d = this.dragged;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 6) d.moved = true;
    if (d.moved) { this.x.at = d.fromX + dx; this.y.at = d.fromY + dy * 0.4; }
  };

  private listen() {
    window.addEventListener("pointermove", this.onMove, { passive: true });
    this.thing.addEventListener("pointerdown", (e) => {
      if (this.closed || !this.performing) return;
      e.preventDefault();
      this.thing.setPointerCapture(e.pointerId);
      this.letGo();
      this.pulled = [e.clientX, e.clientY];
      this.say(this.options.lang === "vi" ? "Ê ê ê!" : "Hey, hey!");
    });
    const drop = () => { this.pulled = null; };
    this.thing.addEventListener("pointerup", drop);
    this.thing.addEventListener("pointercancel", drop);

    this.body.addEventListener("pointerdown", (e) => {
      this.body.setPointerCapture(e.pointerId);
      this.dragged = { x: e.clientX, y: e.clientY, fromX: this.x.at, fromY: this.y.at, moved: false };
    });
    const release = (pressed: boolean) => {
      const d = this.dragged;
      if (!d) return;
      this.dragged = null;
      this.x.speed = this.y.speed = 0;
      if (!d.moved) { if (pressed) this.press(); return; }
      if (this.x.at - d.fromX > 24) { this.options.onFlick(); this.leave(); } else this.go(this.spot.x, this.spot.y);
    };
    this.body.addEventListener("pointerup", () => release(true));
    this.body.addEventListener("pointercancel", () => release(false));
  }
}

function picture(src: string, className: string) {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.draggable = false;
  img.className = className;
  return img;
}
