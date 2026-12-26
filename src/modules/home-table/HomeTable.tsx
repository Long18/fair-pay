import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getOweStatusColors } from "@/lib/status-colors";
import { cn } from "@/lib/utils";
import { mealAt } from "./load-models";
import { HOME_TABLE_PLAY, HOME_TABLE_STAGE, HomeTablePoster } from "./HomeTablePoster";
import { COIN, dailyPuzzle, solve, type Puzzle } from "./puzzle";
import { countDucklings, MAX_DUCKLINGS, rememberSolvedDay } from "./solved-days";
import type { SeatLook, TableScene } from "./table-scene";
import { useTableScene } from "./use-table-scene";

const TINTS = ["#2f9c90", "#3f74b8", "#ee7259", "#f3b340", "#8f7ac2"];
const SEATS: Record<number, [angle: number, stackSide: number][]> = {
  4: [[128, 24], [52, -24], [218, -26], [322, 26]],
  5: [[90, -27], [164, -26], [16, 26], [232, -25], [308, 25]],
};
const looksFor = (count: number): SeatLook[] =>
  SEATS[count].map(([angle, stackSide], i) => ({ angle, stackSide, tint: TINTS[i], hair: i }));

const dayNumber = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const short = (coins: number) => `${(Math.abs(coins) * COIN) / 1000}k`;
const money = (coins: number) => `${(Math.abs(coins) * COIN).toLocaleString("vi-VN")} ₫`;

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
  const [touched, setTouched] = useState(false);
  const [copied, setCopied] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  // Coins land from the render loop, so the rules read and write here and React follows.
  const now = useRef(game);
  const update = useCallback((change: Partial<Game>) => {
    now.current = { ...now.current, ...change };
    setGame(now.current);
  }, []);

  const done = game.nets.every((n) => n === 0);
  const people = puzzle.people;

  const seatPeople = useCallback(
    (table: TableScene) => {
      table.setTable(now.current.nets, looksFor(people.length), { seated: true });
      table.setBrood(countDucklings());
    },
    [people],
  );
  const { slotRef, pillsRef, sceneRef, live, seatNear } = useTableScene({ meal, calm, onReady: seatPeople, onFail });

  // ---- rules ----
  const putDown = useCallback(() => {
    sceneRef.current?.release();
    sceneRef.current?.aim([]);
    update({ picked: null });
    setLine({ key: "intro" });
  }, [sceneRef, update]);

  const pay = useCallback(
    (from: number, to: number) => {
      const table = sceneRef.current;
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
    [day, people, sceneRef, update],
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
        sceneRef.current?.lift(seat);
        sceneRef.current?.aim(nets.flatMap((n, i) => (n < 0 ? [i] : [])));
        update({ picked: seat });
        setLine({ key: "holding", values: { name: people[seat], amount: money(nets[seat]) } });
      } else if (nets[seat] < 0) {
        sceneRef.current?.refuse(seat);
        setLine({ key: "waiting", values: { name: people[seat], amount: money(nets[seat]) } });
      }
    },
    [pay, people, putDown, sceneRef, update],
  );

  const replay = () => {
    sceneRef.current?.setTable(puzzle.nets, looksFor(people.length));
    sceneRef.current?.setBrood(countDucklings());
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

  const notEven = useCallback((i: number) => now.current.nets[i] !== 0, []);

  // ---- pointer: drag a pile across, or tap one person and then the other ----
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    // A finger on a person drags coins; anywhere else it still scrolls the page.
    const keepFinger = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!now.current.busy && seatNear(touch.clientX, touch.clientY, notEven) !== null) e.preventDefault();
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
  }, [notEven, putDown, seatNear]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const { busy, picked, nets } = now.current;
    if (busy || done || e.button) return;
    const pill = (e.target as HTMLElement).closest<HTMLElement>("[data-seat]");
    const seat = pill ? Number(pill.dataset.seat) : seatNear(e.clientX, e.clientY, notEven);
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
      const canGrab = !now.current.busy && seatNear(e.clientX, e.clientY, (i) => now.current.nets[i] > 0) !== null;
      e.currentTarget.style.cursor = canGrab ? "grab" : "";
      return;
    }
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    d.moved = true;
    if (now.current.picked !== d.seat) return;
    e.currentTarget.style.cursor = "grabbing";
    sceneRef.current?.move(e.clientX, e.clientY - (e.pointerType === "touch" ? 26 : 8));
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    e.currentTarget.style.cursor = "";
    if (!d) return;
    if (d.moved) {
      if (now.current.picked !== d.seat) return;
      const to = e.type === "pointercancel" ? null : seatNear(e.clientX, e.clientY, (i) => now.current.nets[i] < 0, 1.7);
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
      if (!move || !dot || !sceneRef.current) return;
      const from = sceneRef.current.anchors(move.from).stack;
      const to = sceneRef.current.anchors(move.to).stack;
      dot.style.setProperty("--x0", `${from.x}px`);
      dot.style.setProperty("--y0", `${from.y}px`);
      dot.style.setProperty("--x1", `${to.x}px`);
      dot.style.setProperty("--y1", `${to.y}px`);
      dot.hidden = false;
    }, 3200);
    return () => clearTimeout(timer);
  }, [sceneRef, showHint]);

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
          ref={slotRef}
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
                  pillsRef.current[i] = element;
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
