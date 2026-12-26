import {
  AmbientLight, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster,
  RingGeometry, Scene, type BufferGeometry, type Material, type MeshStandardMaterialParameters, ShadowMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from "three";
import { readModels, type PackedModels } from "./read-models";

/** Where someone sits, in degrees around the table (270 is nearest the visitor), and how they look. */
export type SeatLook = { angle: number; stackSide: number; tint: string; hair: number };

const COIN_H = 0.088;
const MAX_COINS = 160;
const DUCK_RING = 1.45;
const TAU = Math.PI * 2;
const UP = new Vector3(0, 1, 0);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const smooth = (t: number) => t * t * (3 - 2 * t);

type Coin = {
  seat: number; level: number; jx: number; jz: number; spin: number; p: Vector3; from: Vector3 | null;
  t: number; dur: number; rain: boolean; lag: Vector3; land: (() => void) | null;
};
type Seat = {
  dir: Vector3; group: Group; head: Group; tint: MeshStandardMaterial; ring: Mesh<RingGeometry, MeshBasicMaterial>; stack: Vector3;
  yaw: number; drop: number; hop: number; no: number; lean: Vector2; leanV: Vector2;
};
type Duck = { g: Group; m: Mesh; a: number; v: number; dir: number };
type Point = { x: number; y: number };

export type TableSceneOptions = {
  canvas: HTMLCanvasElement;
  data: PackedModels;
  food: PackedModels;
  dark: boolean;
  /** Reduced motion: every change lands at once and nothing moves on its own. */
  calm: boolean;
  onFrame: () => void;
};
export type TableScene = ReturnType<typeof createTableScene>;

/** The clay table. It only knows seats and coins; rules, words and buttons live with its callers. */
export function createTableScene({ canvas, data, food, dark, calm, onFrame }: TableSceneOptions) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let ratio = Math.min(window.devicePixelRatio || 1, 2);

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 60);
  const models = { ...readModels(data), ...readModels(food) };

  // One clay material for everything: baked occlusion in vertex colours plus a soft rim.
  const clay = (options: MeshStandardMaterialParameters = {}) => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, ...options });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        "float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);\noutgoingLight += diffuseColor.rgb * rim * 0.38;\n#include <opaque_fragment>",
      );
    };
    return m;
  };
  const plain = clay();

  const hemi = new HemisphereLight("#ffffff", "#e9d3ba", 2);
  const fill = new AmbientLight("#ffffff", 0.3);
  const key = new DirectionalLight("#fff1dc", 2.2);
  key.position.set(-4.5, 9, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4.4, right: 4.4, top: 4.4, bottom: -4.4, near: 2, far: 18 });
  key.shadow.radius = 4;
  key.shadow.normalBias = 0.03;
  const back = new DirectionalLight("#cfe9ff", 0.7);
  back.position.set(5, 4, -6);
  scene.add(hemi, fill, key, back);

  const blob = (inner: string, outer: string) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, inner);
    r.addColorStop(1, outer);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new CanvasTexture(c);
  };
  const FLOOR = -1.16;
  const ground = new Mesh(new PlaneGeometry(16, 16), new ShadowMaterial({ opacity: 0.14 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = FLOOR;
  ground.receiveShadow = true;
  const pool = new Mesh(new PlaneGeometry(8.4, 8.4), new MeshBasicMaterial({ map: blob("rgba(255,255,255,1)", "rgba(255,255,255,0)"), transparent: true, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = FLOOR - 0.01;
  const foot = new Mesh(models.foot, plain);
  foot.position.y = FLOOR;
  foot.castShadow = foot.receiveShadow = true;
  scene.add(pool, ground, foot);

  const table = new Group(); // origin at the pivot, top surface at y = LIFT
  const LIFT = 0.26;
  table.position.y = -LIFT + 0.02;
  scene.add(table);
  const top = new Group();
  top.position.y = LIFT;
  table.add(top);
  const add = (geometry: BufferGeometry, material: Material = plain, parent: Group = top) => {
    const m = new Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  add(models.table);
  add(models.susan);
  add(Object.entries(models).find(([name]) => name.startsWith("food"))![1]).position.y = 0.1;

  // Steam
  const puffMap = blob("rgba(255,255,255,.9)", "rgba(255,255,255,0)");
  const steam = Array.from({ length: calm ? 0 : 7 }, (_, i) => {
    const s = new Sprite(new SpriteMaterial({ map: puffMap, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { phase: i / 7, x: Math.sin(i * 2.4) * 0.26, z: Math.cos(i * 2.4) * 0.26 };
    top.add(s);
    return s;
  });

  // Ducks: they slide to whichever side is low.
  const DUCK = 0.43;
  const makeDuck = (geometry: BufferGeometry, scale: number): Duck => {
    const g = new Group();
    const m = add(geometry, plain, g);
    m.scale.setScalar(scale);
    m.position.y = 0.38 * scale;
    top.add(g);
    return { g, m, a: -Math.PI / 2, v: 0, dir: 1 };
  };
  const duck = makeDuck(models.duck, DUCK);
  let brood: Duck[] = [];

  // Highlight rings under people who can receive
  const ringGeometry = new RingGeometry(0.5, 0.58, 40);
  ringGeometry.rotateX(-Math.PI / 2);
  const coinMesh = new InstancedMesh(models.coin, plain, MAX_COINS);
  coinMesh.instanceMatrix.setUsage(DynamicDrawUsage);
  coinMesh.castShadow = coinMesh.receiveShadow = true;
  coinMesh.frustumCulled = false;
  top.add(coinMesh);

  const BITS = calm ? 0 : 70;
  const confetti = new InstancedMesh(new PlaneGeometry(0.11, 0.07), new MeshStandardMaterial({ roughness: 0.6, side: 2 }), Math.max(1, BITS));
  confetti.frustumCulled = false;
  confetti.count = 0;
  scene.add(confetti);
  const bits: { p: Vector3; v: Vector3; r: number; s: number; axis: Vector3 }[] = [];

  let seats: Seat[] = [];
  let coins: Coin[] = [];
  let base = 1;
  let held: { seat: number; from: number; point: Vector3 | null } | null = null;
  let targets: number[] = [];
  let settled = false;
  let settleTime = 0;
  const tilt = new Vector2();
  const tiltV = new Vector2();
  let time = 0;

  const seatDir = (deg: number) => new Vector3(Math.cos((deg * Math.PI) / 180), 0, -Math.sin((deg * Math.PI) / 180));

  /**
   * nets: coins still owed (+) or waited for (-), one per look. `even` is the pile everyone has when all is paid;
   * it must be more than anyone waits for. `seated` skips people popping up, to match the poster.
   */
  function setTable(nets: number[], looks: SeatLook[], { even = Math.max(1, ...nets.map((v) => -v)) + 1, seated = false } = {}) {
    for (const s of seats) { top.remove(s.group, s.ring); s.tint.dispose(); }
    base = even;
    settled = false;
    held = null;
    targets = [];
    confetti.count = 0;
    bits.length = 0;
    seats = looks.map((look, i) => {
      const dir = seatDir(look.angle);
      const group = new Group();
      const tint = clay({ color: new Color(look.tint) });
      add(models.body, tint, group);
      const head = new Group();
      head.position.set(0, 1.04, 0);
      add(models.head, plain, head);
      add(models[`hair${look.hair}`], plain, head);
      group.add(head);
      group.position.copy(dir).multiplyScalar(2.36);
      // Face the middle, but never turn the back to the visitor.
      const facing = new Vector3(-dir.x * 0.75, 0, -dir.z * 0.45 + 1).normalize();
      const yaw = Math.atan2(-facing.z, facing.x);
      top.add(group);
      const ring = new Mesh(ringGeometry, new MeshBasicMaterial({ color: "#00807e", transparent: true, opacity: 0, depthWrite: false }));
      ring.position.copy(group.position).setY(0.012);
      top.add(ring);
      const stack = seatDir(look.angle + look.stackSide).multiplyScalar(2.2);
      return { dir, group, head, tint, ring, stack, yaw, drop: seated || calm ? 1 : -0.12 * i, hop: 0, no: 0, lean: new Vector2(), leanV: new Vector2() };
    });
    coins = [];
    nets.forEach((net, seat) => {
      for (let level = 0; level < base + net; level++) {
        const k = coins.length;
        coins.push({
          seat, level, jx: Math.sin(k * 12.9) * 0.022, jz: Math.cos(k * 7.3) * 0.022, spin: k * 1.7,
          p: new Vector3(), from: null, land: null, t: calm ? 1 : -0.55 - level * 0.055 - seat * 0.1, dur: 0.42, rain: !calm, lag: new Vector3(),
        });
      }
    });
    coinMesh.count = coins.length;
    tilt.set(0, 0);
    tiltV.set(0, 0);
    if (calm) tilt.copy(goalTilt());
    wake();
  }

  function setBrood(count: number) {
    for (const d of brood) top.remove(d.g);
    brood = Array.from({ length: count }, (_, i) => Object.assign(makeDuck(models.duckling, 0.2), { a: duck.a - 0.45 * (i + 1) }));
    wake();
  }

  const load: number[] = [];
  const goalSum = new Vector2();
  /** Weight only counts coins that are lying on the table, so lifting a pile already rocks it. */
  function goalTilt() {
    const sum = goalSum.set(0, 0);
    load.length = seats.length;
    load.fill(0);
    for (const c of coins) if (c.t >= 1 && !(held && held.seat === c.seat && c.level >= held.from)) load[c.seat]++;
    seats.forEach((s, i) => { sum.x += s.dir.x * (load[i] - base); sum.y += s.dir.z * (load[i] - base); });
    if (coins.some((c) => c.t < 1 && c.rain)) sum.multiplyScalar(0.35);
    const l = sum.length();
    return l ? sum.multiplyScalar((0.215 * (1 - Math.exp(-l / 4.2))) / l) : sum;
  }

  const m4 = new Matrix4();
  const q = new Quaternion();
  const q2 = new Quaternion();
  const v = new Vector3();
  const w = new Vector3();
  const one = new Vector3(1, 1, 1);
  const zero = new Vector3(0, 0, 0);
  const restPosition = (c: Coin, out: Vector3) => {
    const s = seats[c.seat].stack;
    const slide = c.level * COIN_H * 0.62;
    return out.set(s.x + c.jx + tilt.x * slide, c.level * COIN_H, s.z + c.jz + tilt.y * slide);
  };

  function step(dt: number) {
    time += dt;
    let busy = false;

    // Table: an underdamped spring, so it overshoots and rocks.
    const goal = goalTilt();
    const sway = settled || calm ? 0 : 0.006;
    goal.x += Math.sin(time * 1.3) * sway;
    goal.y += Math.cos(time * 1.05) * sway;
    const stiff = settled ? 46 : 38;
    const damp = settled ? 4.6 : 3.6;
    for (const k of ["x", "y"] as const) {
      tiltV[k] += ((goal[k] - tilt[k]) * stiff - tiltV[k] * damp) * dt;
      tilt[k] += tiltV[k] * dt;
    }
    if (calm) { tilt.copy(goalTilt()); tiltV.set(0, 0); }
    if (tiltV.length() > 0.03) busy = true; // the slow sway does not count as movement
    const amount = tilt.length();
    if (amount > 1e-5) table.quaternion.setFromAxisAngle(v.set(tilt.y / amount, 0, -tilt.x / amount), amount);
    else table.quaternion.identity();

    // Coins
    coins.forEach((c, i) => {
      restPosition(c, v);
      let turn = 0;
      if (c.t < 1) {
        busy = true;
        c.t += dt / c.dur;
        if (c.t >= 1) {
          c.t = 1;
          const s = seats[c.seat];
          tiltV.x += s.dir.x * 0.09;
          tiltV.y += s.dir.z * 0.09;
          c.land?.();
          c.land = null;
          c.rain = false;
          c.lag.set(0, 0, 0);
        } else {
          const t = Math.max(0, c.t);
          if (c.rain) {
            v.y += (1 - t * t) * 2.6;
            turn = (1 - t) * 3;
          } else {
            const e = smooth(t);
            const from = c.from ?? v;
            const x = from.x + (v.x - from.x) * e;
            const z = from.z + (v.z - from.z) * e;
            v.set(x, from.y + (v.y - from.y) * e + Math.sin(Math.PI * t) * 1.25, z);
            turn = t * TAU;
          }
        }
      } else if (held && held.seat === c.seat && c.level >= held.from) {
        // A lifted pile trails behind the finger, top coin last.
        busy = true;
        const k = c.level - held.from;
        if (held.point) w.set(held.point.x + c.jx, held.point.y + k * COIN_H * 1.15, held.point.z + c.jz);
        else w.copy(v).setY(v.y + 0.42 + Math.sin(time * 4 + k * 0.4) * 0.03 + k * 0.02);
        c.lag.add(w.sub(v).sub(c.lag).multiplyScalar(1 - Math.exp(-dt * (calm ? 99 : 20 - Math.min(12, k * 2)))));
        v.add(c.lag);
      } else if (c.lag.lengthSq() > 1e-5) {
        busy = true;
        c.lag.multiplyScalar(Math.exp(-dt * 14));
        v.add(c.lag);
      }
      c.p.copy(v);
      q.setFromAxisAngle(UP, c.spin);
      if (turn) q.multiply(q2.setFromAxisAngle(w.set(1, 0, 0), turn));
      m4.compose(v, q, c.rain && c.t <= 0 ? zero : one);
      coinMesh.setMatrixAt(i, m4);
    });
    coinMesh.instanceMatrix.needsUpdate = true;

    // People brace against the slope, hop when all is even.
    seats.forEach((s, i) => {
      if (s.drop < 1) { s.drop = Math.min(1, s.drop + dt * 2.2); busy = true; }
      const d = clamp(s.drop, 0, 1);
      const pop = d === 1 ? 1 : 1 + 2.2 * (d - 1) ** 3 + 1.2 * (d - 1) ** 2;
      for (const k of ["x", "y"] as const) {
        const goalLean = -tilt[k] * 1.25;
        s.leanV[k] += ((goalLean - s.lean[k]) * 60 - s.leanV[k] * 6) * dt;
        s.lean[k] += s.leanV[k] * dt;
      }
      if (calm) s.lean.copy(tilt).multiplyScalar(-1.25);
      let y = 0;
      if (settled && !calm) {
        const t = settleTime - i * 0.11;
        if (t > 0 && t < 1.5) { y = Math.abs(Math.sin((t / 0.5) * Math.PI)) * 0.42 * (1 - t / 1.5); busy = true; }
      }
      if (s.hop > 0) { s.hop -= dt * 2.6; y += Math.sin(clamp(s.hop, 0, 1) * Math.PI) * 0.16; busy = true; }
      if (s.no > 0) { s.no -= dt * 1.8; busy = true; }
      s.group.position.set(s.dir.x * 2.36, y, s.dir.z * 2.36);
      s.group.scale.setScalar(Math.max(0.001, pop));
      const l = s.lean.length();
      q.setFromAxisAngle(UP, s.yaw);
      if (l > 1e-5) q.premultiply(q2.setFromAxisAngle(v.set(s.lean.y / l, 0, -s.lean.x / l), l));
      s.group.quaternion.copy(q);
      // Heads follow the lifted coins, otherwise the duck.
      const focus = held?.point ?? duck.g.position;
      const yaw = Math.atan2(-(focus.z - s.group.position.z), focus.x - s.group.position.x);
      const want = settled ? 0 : clamp(wrap(yaw - s.yaw), -0.6, 0.6);
      s.head.rotation.y += (want - s.head.rotation.y) * (1 - Math.exp(-dt * 7));
      if (s.no > 0) s.head.rotation.y = Math.sin(s.no * 18) * 0.4 * s.no;
      const on = targets.includes(i);
      const o = s.ring.material;
      o.opacity += ((on ? 0.65 + Math.sin(time * 5) * 0.25 : 0) - o.opacity) * (1 - Math.exp(-dt * 10));
      s.ring.visible = o.opacity > 0.01;
      s.ring.scale.setScalar(1 + (on ? Math.sin(time * 5) * 0.04 : 0));
    });

    // Duck: a pendulum on a ring. When the table is flat it goes for a stroll with its brood.
    if (settled) duck.v += (0.75 - duck.v) * (1 - Math.exp(-dt * 1.6));
    else {
      const down = Math.atan2(tilt.y, tilt.x);
      duck.v += Math.sin(down - duck.a) * amount * 62 * dt;
      duck.v *= Math.exp(-dt * 1.9);
    }
    if (calm) { duck.a = Math.atan2(tilt.y, tilt.x) || 0; duck.v = 0; }
    duck.a += duck.v * dt;
    if (Math.abs(duck.v) > 0.25) { duck.dir = Math.sign(duck.v); if (!settled) busy = true; }
    const place = (d: Duck, speed: number, k: number) => {
      d.g.position.set(Math.cos(d.a) * DUCK_RING, 0, Math.sin(d.a) * DUCK_RING);
      // Tangent heading while moving; sliding ducks face up the slope.
      const heading = Math.abs(speed) > 0.3 || settled ? -d.a - (Math.PI / 2) * d.dir : -d.a + Math.PI - 0.7;
      d.g.rotation.y += wrap(heading - d.g.rotation.y) * (calm ? 1 : 0.1);
      const walk = settled ? 1 : clamp(amount * 5 + Math.abs(speed) * 0.4, 0, 1);
      d.m.rotation.x = calm ? 0 : Math.sin(time * (settled ? 9 : 17) + k) * 0.13 * walk;
      d.g.position.y = calm ? 0 : Math.abs(Math.sin(time * (settled ? 4.5 : 8.5) + k)) * 0.05 * walk;
    };
    place(duck, duck.v, 0);
    let ahead = duck;
    brood.forEach((d, i) => {
      const gap = wrap(ahead.a - d.a);
      const want = i ? 0.3 : 0.44;
      const move = Math.abs(gap) > want ? (gap - Math.sign(gap) * want) * (calm ? 1 : 1 - Math.exp(-dt * 7)) : 0;
      d.a += move;
      if (Math.abs(move) > 0.002) d.dir = Math.sign(move);
      place(d, dt ? move / dt : 0, i + 1);
      ahead = d;
    });

    for (const s of steam) {
      const t = (time * 0.16 + s.userData.phase) % 1;
      s.position.set(s.userData.x + Math.sin(t * 5 + s.userData.phase * 9) * 0.12, 0.5 + t * 1.35, s.userData.z);
      s.scale.setScalar(0.35 + t * 0.75);
      s.material.opacity = Math.sin(t * Math.PI) * steamLevel;
    }

    if (settled) settleTime += dt;
    if (bits.length) {
      busy = true;
      bits.forEach((b, i) => {
        b.v.y -= 5.2 * dt;
        b.v.multiplyScalar(Math.exp(-dt * 1.1));
        b.p.addScaledVector(b.v, dt);
        b.r += dt * b.s;
        const life = clamp((b.p.y - FLOOR) * 3, 0, 1);
        m4.compose(b.p, q.setFromAxisAngle(b.axis, b.r), v.setScalar(life));
        confetti.setMatrixAt(i, m4);
      });
      confetti.instanceMatrix.needsUpdate = true;
      if (bits.every((b) => b.p.y < FLOOR)) { bits.length = 0; confetti.count = 0; }
    }
    return busy;
  }

  // ---- drawing: full rate while something moves, 30 fps when idle, nothing when unseen ----
  let raf = 0;
  let last = 0;
  let seen = true;
  let quietSince = 0;
  let running = false;
  let steamLevel = 0.3;
  let samples: number[] = [];
  const wake = () => {
    quietSince = performance.now();
    if (!running && seen && !document.hidden) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
  };
  function draw() {
    renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
    renderer.render(scene, camera);
  }
  function loop(now: number) {
    if (!seen || document.hidden) { running = false; return; }
    raf = requestAnimationFrame(loop);
    const idle = now - quietSince > 1200;
    if (idle && now - last < 31) return;
    const gap = Math.max(1, now - last);
    last = now;
    // Fixed small steps keep the springs stable when a phone stutters.
    let rest = Math.min(gap / 1000, 0.1);
    let busy = false;
    while (rest > 0) { busy = step(Math.min(rest, 1 / 60)) || busy; rest -= 1 / 60; }
    if (Math.abs(peek.tx - peek.x) + Math.abs(peek.ty - peek.y) > 0.002) {
      const k = 1 - Math.exp(-Math.min(gap, 100) / 220);
      peek.x += (peek.tx - peek.x) * k;
      peek.y += (peek.ty - peek.y) * k;
      lookFrom();
      busy = true;
    }
    draw();
    onFrame();
    if (busy) quietSince = now;
    if (!idle) judge(gap);
    if (calm && !busy) { cancelAnimationFrame(raf); running = false; }
    // Nobody is touching it: rest until the next touch, scroll or move of the mouse.
    else if (now - quietSince > 25000) { cancelAnimationFrame(raf); running = false; }
  }
  /** Drop resolution, then shadows, when the phone cannot keep up. */
  let level = 0;
  function judge(gap: number) {
    if (gap > 250) return;
    samples.push(gap);
    if (samples.length < 50) return;
    const slow = samples.sort((a, b) => a - b)[30];
    samples = [];
    if (slow < 23 || level > 2) return;
    level++;
    if (level === 1) ratio = Math.min(ratio, 1.4);
    else if (level === 2) ratio = 1;
    else { renderer.shadowMap.enabled = false; key.castShadow = false; pool.material.opacity *= 1.6; }
    resize();
  }

  // The view leans a few degrees with the mouse, so the table reads as a real object.
  let eye = { distance: 16, elevation: 0.66 };
  const peek = { x: 0, y: 0, tx: 0, ty: 0 };
  function lookFrom() {
    const a = peek.x * 0.17;
    const e = eye.elevation + peek.y * 0.07;
    camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(eye.distance);
    camera.lookAt(0, 0, 0);
    camera.position.y += 0.1;
    camera.updateMatrixWorld();
  }
  const onMouse = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || calm || !seen) return;
    peek.tx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
    peek.ty = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    wake();
  };

  let view = { width: 1, height: 1 };
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    view = { width: r.width, height: r.height };
    renderer.setPixelRatio(ratio);
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max(3.62 / (half * camera.aspect), 2.95 / half);
    const elevation = 0.66;
    eye = { distance, elevation };
    camera.updateProjectionMatrix();
    lookFrom();
    wake();
  }

  function setDark(value: boolean) {
    dark = value;
    hemi.intensity = dark ? 0.8 : 1.62;
    hemi.color.set(dark ? "#cfd8ea" : "#ffffff");
    hemi.groundColor.set(dark ? "#6b5444" : "#ecd9c4");
    fill.intensity = dark ? 0.1 : 0.25;
    key.intensity = dark ? 2.1 : 1.65;
    key.color.set(dark ? "#ffdcae" : "#fff2df");
    back.intensity = dark ? 1.1 : 0.6;
    ground.material.opacity = dark ? 0.5 : 0.13;
    pool.material.color.set(dark ? "#a8794a" : "#4d3a2a");
    pool.material.opacity = dark ? 0.3 : 0.2;
    steamLevel = dark ? 0.2 : 0.5;
    wake();
  }

  const ray = new Raycaster();
  const plane = new Plane(UP, -1.05);
  const toLocal = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    const hit = new Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    const l = Math.hypot(hit.x, hit.z);
    if (l > 3.6) hit.multiplyScalar(3.6 / l).setY(1.05);
    return top.worldToLocal(hit);
  };
  const project = (local: Vector3): Point => {
    const out = new Vector3();
    out.copy(local);
    top.localToWorld(out).project(camera);
    return { x: (out.x * 0.5 + 0.5) * view.width, y: (0.5 - out.y * 0.5) * view.height };
  };

  const api = {
    setTable, setBrood, setDark,
    seatCount: () => seats.length,
    /** Screen anchors, in canvas pixels. */
    anchors(i: number) {
      const s = seats[i];
      const front = s.dir.z > 0.3;
      return {
        front,
        label: project(v.copy(s.group.position).add(w.set(0, front ? -0.34 : 1.62, front ? 0.42 : 0))),
        body: project(v.copy(s.group.position).setY(0.55)),
        stack: project(v.copy(s.stack).setY(0.35)),
      };
    },
    /** Picks up the top `count` coins; by default everything this person owes. */
    lift(seat: number, count?: number) {
      const pile = coins.filter((c) => c.seat === seat).length;
      held = { seat, from: count === undefined ? base : Math.max(0, pile - count), point: null };
      wake();
    },
    pile: (seat: number) => coins.filter((c) => c.seat === seat).length,
    move(x: number, y: number) { if (held) { held.point = toLocal(x, y); wake(); } },
    release() { held = null; wake(); },
    aim(list: number[]) { targets = list; wake(); },
    refuse(seat: number) { seats[seat].no = 1; wake(); },
    transfer(from: number, to: number, amount: number, onLand: (landed: number) => void) {
      let landing = coins.filter((c) => c.seat === to).length;
      const moving = coins.filter((c) => c.seat === from).sort((a, b) => b.level - a.level).slice(0, amount);
      held = null;
      settled = false;
      moving.forEach((c, k) => {
        c.from = c.p.clone();
        c.seat = to;
        c.level = landing++;
        c.lag.set(0, 0, 0);
        c.t = calm ? 1 : -k * 0.17;
        c.dur = 0.44;
        c.land = () => { seats[to].hop = 1; onLand(k + 1); };
        if (calm) { c.land(); c.land = null; }
      });
      wake();
    },
    celebrate() {
      settled = true;
      settleTime = 0;
      targets = [];
      const colors = ["#00807e", "#f3b340", "#ee7259", "#3f74b8", "#fbf6ee"];
      for (let i = 0; i < BITS; i++) {
        const a = Math.random() * TAU;
        const r = 0.8 + Math.random() * 1.9;
        bits.push({ p: new Vector3(Math.cos(a) * 0.5, 0.9, Math.sin(a) * 0.5), v: new Vector3(Math.cos(a) * r, 3.4 + Math.random() * 2.4, Math.sin(a) * r), r: a, s: 4 + Math.random() * 8, axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize() });
        confetti.setColorAt(i, new Color(colors[i % colors.length]));
      }
      confetti.count = bits.length;
      if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
      wake();
    },
    dispose() {
      cancelAnimationFrame(raf);
      running = false;
      seen = false;
      observer.disconnect(); sizes.disconnect(); document.removeEventListener("visibilitychange", wake); window.removeEventListener("scroll", wake); window.removeEventListener("pointermove", onMouse);
      scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  const observer = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); });
  observer.observe(canvas);
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("scroll", wake, { passive: true });
  canvas.addEventListener("pointermove", wake, { passive: true });
  window.addEventListener("pointermove", onMouse, { passive: true });
  setDark(dark);
  resize();
  return api;
}
