import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getOweStatusColors } from "@/lib/status-colors";
import { cn } from "@/lib/utils";
import { HOME_TABLE_PLAY, HOME_TABLE_STAGE, HomeTablePoster } from "./HomeTablePoster";
import { COIN, dailyPuzzle, solve, type Puzzle } from "./puzzle";
import type { PackedModels } from "./read-models";
import { countDucklings, MAX_DUCKLINGS, rememberSolvedDay } from "./solved-days";
import { createTableScene, type TableScene } from "./table-scene";
import baseUrl from "./models/base.json?url";
import coffeeUrl from "./models/food0.json?url";
import lunchUrl from "./models/food1.json?url";
import bubbleTeaUrl from "./models/food2.json?url";
import hotpotUrl from "./models/food3.json?url";

const FOOD_URLS = [coffeeUrl, lunchUrl, bubbleTeaUrl, hotpotUrl];
const mealAt = (hour: number) => (hour >= 5 && hour < 10 ? 0 : hour >= 10 && hour < 15 ? 1 : hour >= 15 && hour < 18 ? 2 : 3);
const dayNumber = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const isDark = () => document.documentElement.classList.contains("dark");
const short = (coins: number) => `${(Math.abs(coins) * COIN) / 1000}k`;
const money = (coins: number) => `${(Math.abs(coins) * COIN).toLocaleString("vi-VN")} ₫`;

async function getModels(url: string): Promise<PackedModels> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
  return response.json();
}

type Game = { nets: number[]; moves: number; picked: number | null; busy: boolean; helped: boolean };
type Drag = { seat: number; x: number; y: number; moved: boolean; pickedBefore: number | null };
type Line = { key: string; values?: Record<string, string | number> };

/** Bill splitting as a balance toy: the table leans toward whoever still owes until every coin is where it belongs. */
export default function HomeTable({ onFail }: { onFail: () => void }) {
  const { t } = useTranslation();
  const calm = useReducedMotion();
  const [{ day, meal }] = useState(() => {
    const now = new Date();
    return { day: dayNumber(now), meal: mealAt(now.getHours()) };
  });
  const [puzzle] = useState<Puzzle>(() => dailyPuzzle(day, meal));
  const [game, setGame] = useState<Game>(() => ({ nets: puzzle.nets, moves: 0, picked: null, busy: false, helped: false }));
  const [line, setLine] = useState<Line>({ key: "intro" });
  const [ducklings, setDucklings] = useState(countDucklings);
  const [live, setLive] = useState(false);
  const [touched, setTouched] = useState(false);
  const [copied, setCopied] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const canvasSlot = useRef<HTMLDivElement>(null);
  const pills = useRef<(HTMLButtonElement | null)[]>([]);
  const hint = useRef<HTMLDivElement>(null);
  const scene = useRef<TableScene | null>(null);
  const drag = useRef<Drag | null>(null);
  // Coins land from the render loop, so the rules read and write here and React follows.
  const now = useRef(game);
  const update = useCallback((change: Partial<Game>) => {
    now.current = { ...now.current, ...change };
    setGame(now.current);
  }, []);

  const done = game.nets.every((n) => n === 0);
  const people = puzzle.people;

  // ---- scene ----
  useEffect(() => {
    const slot = canvasSlot.current;
    if (!slot) return;
    let cancelled = false;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full";
    slot.append(canvas);

    const placePills = () => {
      const width = canvas.clientWidth;
      pills.current.forEach((pill, i) => {
        if (!pill || !scene.current) return;
        const { label, front } = scene.current.anchors(i);
        const half = pill.offsetWidth / 2 + 6;
        const x = Math.min(width - half, Math.max(half, label.x));
        pill.style.transform = `translate(${x.toFixed(1)}px, ${label.y.toFixed(1)}px) translate(-50%, ${front ? "0" : "-100%"})`;
      });
    };

    Promise.all([getModels(baseUrl), getModels(FOOD_URLS[meal])])
      .then(([data, food]) => {
        if (cancelled) return;
        scene.current = createTableScene({ canvas, data, food, dark: isDark(), calm, onFrame: placePills });
        scene.current.setTable(now.current.nets, { seated: true });
        scene.current.setBrood(countDucklings());
        requestAnimationFrame(() => requestAnimationFrame(() => !cancelled && setLive(true)));
      })
      .catch(() => !cancelled && onFail());

    const theme = new MutationObserver(() => scene.current?.setDark(isDark()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      cancelled = true;
      theme.disconnect();
      scene.current?.dispose();
      scene.current = null;
      canvas.remove();
    };
  }, [calm, meal, onFail]);

  // ---- rules ----
  const putDown = useCallback(() => {
    scene.current?.release();
    scene.current?.aim([]);
    update({ picked: null });
    setLine({ key: "intro" });
  }, [update]);

  const pay = useCallback(
    (from: number, to: number) => {
      const table = scene.current;
      const { nets, moves } = now.current;
      const amount = Math.min(nets[from], -nets[to]);
      if (!table || amount <= 0) return false;
      setTouched(true);
      update({ busy: true, picked: null, moves: moves + 1 });
      setLine({ key: "paid", values: { from: people[from], to: people[to], amount: money(amount) } });
      table.aim([]);
      table.transfer(from, to, amount, (landed) => {
        const next = now.current.nets.slice();
        next[from]--;
        next[to]++;
        const last = landed === amount;
        update({ nets: next, busy: !last });
        if (!last || next.some(Boolean)) return;
        rememberSolvedDay(day);
        const count = Math.max(1, countDucklings());
        setDucklings(count);
        table.setBrood(count);
        table.celebrate();
      });
      return true;
    },
    [day, people, update],
  );

  const choose = useCallback(
    (seat: number) => {
      const { nets, picked, busy } = now.current;
      if (busy) return;
      if (picked !== null && nets[seat] < 0) {
        pay(picked, seat);
      } else if (picked === seat) {
        putDown();
      } else if (nets[seat] > 0) {
        setTouched(true);
        scene.current?.lift(seat);
        scene.current?.aim(nets.flatMap((n, i) => (n < 0 ? [i] : [])));
        update({ picked: seat });
        setLine({ key: "holding", values: { name: people[seat], amount: money(nets[seat]) } });
      } else if (nets[seat] < 0) {
        scene.current?.refuse(seat);
        setLine({ key: "waiting", values: { name: people[seat], amount: money(nets[seat]) } });
      }
    },
    [pay, people, putDown, update],
  );

  const replay = () => {
    scene.current?.setTable(puzzle.nets);
    scene.current?.setBrood(countDucklings());
    update({ nets: puzzle.nets, moves: 0, picked: null, busy: false, helped: false });
    setLine({ key: "intro" });
  };

  // "Let FairPay split it": one transfer after another until the table is level.
  useEffect(() => {
    if (!game.helped || game.busy || done) return;
    const timer = setTimeout(() => {
      const next = solve(now.current.nets)[0];
      if (next) pay(next.from, next.to);
    }, 260);
    return () => clearTimeout(timer);
  }, [game.helped, game.busy, done, pay]);

  // ---- pointer: drag a pile across, or tap one person and then the other ----
  const seatNear = useCallback((x: number, y: number, accept: (net: number) => boolean, slack = 1) => {
    const box = canvasSlot.current?.getBoundingClientRect();
    const table = scene.current;
    if (!box || !table) return null;
    let nearest: number | null = null;
    let best = Math.max(46, box.width * 0.085) * slack;
    now.current.nets.forEach((net, i) => {
      if (!accept(net)) return;
      const { body, stack, label } = table.anchors(i);
      for (const p of [body, stack, label]) {
        const d = Math.hypot(p.x + box.left - x, p.y + box.top - y);
        if (d < best) {
          best = d;
          nearest = i;
        }
      }
    });
    return nearest as number | null;
  }, []);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    // A finger on a person drags coins; anywhere else it still scrolls the page.
    const keepFinger = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!now.current.busy && seatNear(touch.clientX, touch.clientY, Boolean) !== null) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && now.current.picked !== null) putDown();
    };
    element.addEventListener("touchstart", keepFinger, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      element.removeEventListener("touchstart", keepFinger);
      window.removeEventListener("keydown", onKey);
    };
  }, [putDown, seatNear]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const { busy, picked, nets } = now.current;
    if (busy || done || e.button) return;
    const pill = (e.target as HTMLElement).closest<HTMLElement>("[data-seat]");
    const seat = pill ? Number(pill.dataset.seat) : seatNear(e.clientX, e.clientY, Boolean);
    if (seat === null) {
      if (picked !== null) putDown();
      return;
    }
    drag.current = { seat, x: e.clientX, y: e.clientY, moved: false, pickedBefore: picked };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (picked === null || (nets[seat] > 0 && picked !== seat)) {
      if (picked !== null) update({ picked: null });
      choose(seat);
    }
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) {
      const canGrab = !now.current.busy && seatNear(e.clientX, e.clientY, (n) => n > 0) !== null;
      e.currentTarget.style.cursor = canGrab ? "grab" : "";
      return;
    }
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    d.moved = true;
    if (now.current.picked !== d.seat) return;
    e.currentTarget.style.cursor = "grabbing";
    scene.current?.move(e.clientX, e.clientY - (e.pointerType === "touch" ? 26 : 8));
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    e.currentTarget.style.cursor = "";
    if (!d) return;
    if (d.moved) {
      if (now.current.picked !== d.seat) return;
      const to = e.type === "pointercancel" ? null : seatNear(e.clientX, e.clientY, (n) => n < 0, 1.7);
      if (to === null || !pay(d.seat, to)) putDown();
    } else if (d.pickedBefore !== null && (d.pickedBefore === d.seat || now.current.nets[d.seat] < 0)) {
      choose(d.seat);
    }
  };

  // ---- a dot that shows the first move ----
  const showHint = live && !touched && !calm;
  useEffect(() => {
    if (!showHint) return;
    const timer = setTimeout(() => {
      const move = solve(now.current.nets)[0];
      const dot = hint.current;
      if (!move || !dot || !scene.current) return;
      const from = scene.current.anchors(move.from).stack;
      const to = scene.current.anchors(move.to).stack;
      dot.style.setProperty("--x0", `${from.x}px`);
      dot.style.setProperty("--y0", `${from.y}px`);
      dot.style.setProperty("--x1", `${to.x}px`);
      dot.style.setProperty("--y1", `${to.y}px`);
      dot.hidden = false;
    }, 3200);
    return () => clearTimeout(timer);
  }, [showHint]);

  const copyResult = async () => {
    const date = new Date(day * 864e5).toLocaleDateString("vi-VN", { timeZone: "UTC", day: "numeric", month: "numeric" });
    const text = t("guest.table.share", { date, moves: game.moves, best: puzzle.best, url: window.location.origin });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard refused: the button simply keeps its label.
    }
  };

  const result = game.helped ? "doneHelped" : game.moves <= puzzle.best ? "doneBest" : "doneMore";

  return (
    <>
      <div
        ref={stage}
        className={HOME_TABLE_STAGE}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <HomeTablePoster hidden={live} />
        <div
          ref={canvasSlot}
          aria-hidden="true"
          className={cn("home-table-fade absolute inset-0 transition-opacity duration-500", !live && "opacity-0")}
        />
        <div
          role="group"
          aria-label={t("guest.table.people")}
          className={cn("pointer-events-none absolute inset-0 transition-opacity duration-300", live ? "delay-500" : "opacity-0")}
        >
          {people.map((name, i) => {
            const net = game.nets[i];
            const canReceive = game.picked !== null && net < 0;
            return (
              <button
                key={name}
                type="button"
                data-seat={i}
                ref={(element) => {
                  pills.current[i] = element;
                }}
                // Pointers go through the stage; this is for keyboards and screen readers.
                onClick={(e) => e.detail === 0 && choose(i)}
                className={cn(
                  "pointer-events-auto absolute left-0 top-0 inline-flex h-7 touch-none items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-2.5 text-xs font-semibold shadow-sm transition-[border-color,box-shadow] after:absolute after:-inset-2",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  game.picked === i && "border-destructive",
                  canReceive && "border-primary ring-3 ring-primary/20",
                )}
              >
                {name}
                <span
                  className={cn(
                    "tabular-nums",
                    net ? getOweStatusColors(net > 0 ? "owe" : "owed").text : "text-primary",
                  )}
                >
                  {net ? t(net > 0 ? "guest.table.owes" : "guest.table.gets", { amount: short(net) }) : t("guest.table.even")}
                </span>
              </button>
            );
          })}
        </div>
        {showHint ? (
          <div
            ref={hint}
            hidden
            aria-hidden="true"
            className="home-table-hint pointer-events-none absolute -left-4 -top-4 size-8 rounded-full border-2 border-primary bg-primary/30"
          />
        ) : null}
      </div>

      <section className={HOME_TABLE_PLAY} aria-label={t("guest.table.title")}>
        <ul className={cn("hidden min-h-[60px] text-[13px] leading-5 text-muted-foreground sm:block", done && "sm:max-lg:hidden")}>
          {puzzle.bills.map((bill) => (
            <li key={bill.item}>
              <b className="font-semibold text-foreground">
                {t(`guest.table.items.${bill.item}`)} {bill.total / 1000}k
              </b>{" "}
              {t("guest.table.bill", { name: bill.payer, count: bill.size })}
            </li>
          ))}
        </ul>
        <p aria-live="polite" className={cn("text-balance text-[15px] lg:text-pretty", done ? "font-semibold" : "min-h-[3em]")}>
          {done ? t(`guest.table.${result}`, { moves: game.moves, best: puzzle.best }) : t(`guest.table.${line.key}`, line.values)}
        </p>
        {done ? (
          <p className="text-balance text-sm text-muted-foreground lg:text-pretty">
            {t(ducklings >= MAX_DUCKLINGS ? "guest.table.ducklingsFull" : "guest.table.ducklings", { count: ducklings })}
          </p>
        ) : null}
        <div className="flex min-h-10 flex-wrap items-center justify-center gap-2">
          {done ? (
            <Button variant="outline" className="h-10" onClick={copyResult}>
              {t(copied ? "guest.table.copied" : "guest.table.copy")}
            </Button>
          ) : (
            <Button
              variant="outline"
              className="h-10"
              disabled={!live || game.busy || game.helped}
              onClick={() => {
                if (game.picked !== null) putDown();
                setTouched(true);
                update({ helped: true });
              }}
            >
              {t("guest.table.solve")}
            </Button>
          )}
          {game.moves > 0 ? (
            <Button variant="outline" className="h-10" disabled={game.busy} onClick={replay}>
              {t("guest.table.replay")}
            </Button>
          ) : null}
        </div>
      </section>
    </>
  );
}
