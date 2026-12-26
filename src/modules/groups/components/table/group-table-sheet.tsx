import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { useDebtReminder } from "@/hooks/balance/use-debt-reminder";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { formatNumber } from "@/lib/locale-utils";
import { getOweStatusColors } from "@/lib/status-colors";
import { cn } from "@/lib/utils";
import { mealAt } from "@/modules/home-table/load-models";
import "@/modules/home-table/home-table.css";
import type { TableScene } from "@/modules/home-table/table-scene";
import { useTableScene } from "@/modules/home-table/use-table-scene";
import type { DirectDebt } from "@/modules/payments/hooks/use-balance-calculation";
import type { UserBalance } from "@/modules/payments/types";
import { coinMove, coinNets, coinsFor, groupLooks, planCoins, seatGuests } from "./seating";

const money = (amount: number) => `${formatNumber(amount)} ₫`;

export interface GroupTableProps {
  balances: UserBalance[];
  directDebts: DirectDebt[];
  identityId: string;
  /** The same "I paid" the balances tab uses. Resolves to whether the debt was recorded. */
  onMarkPaid: (toUserId: string) => Promise<boolean>;
  isMarkingPaid: boolean;
}

type Drag = { seat: number; x: number; y: number; lifted: boolean };

/**
 * The group's debts as a table that leans toward whoever still owes.
 *
 * Coins never decide anything. They follow `directDebts`: a payment is recorded first, the
 * refreshed debts come in, and only then do the coins move. Undo and other people's payments
 * take the same road back.
 */
function GroupTable({ balances, directDebts, identityId, onMarkPaid, isMarkingPaid }: GroupTableProps) {
  const { t } = useTranslation();
  const calm = useReducedMotion();
  const { remind, isReminding } = useDebtReminder();
  const [meal] = useState(() => mealAt(new Date().getHours()));
  // Seats and the value of a coin stay put while the table is open, so a payment never reshuffles people.
  const [guests] = useState(() => seatGuests(balances, directDebts, identityId));
  const plan = useRef(planCoins(directDebts, guests));
  const shown = useRef<number[]>([]);
  const flying = useRef(false);
  const drag = useRef<Drag | null>(null);
  const putBack = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [holding, setHolding] = useState(false);
  const [waiting, setWaiting] = useState(false);
  /** Counts finished flights, so debts that changed meanwhile get their turn. */
  const [landings, setLandings] = useState(0);
  const [failed, setFailed] = useState(false);

  const mine = useMemo(() => directDebts.filter((d) => d.from === identityId), [directDebts, identityId]);
  const toMe = useMemo(() => directDebts.filter((d) => d.to === identityId), [directDebts, identityId]);
  const nets = useMemo(() => {
    const byId = new Map(balances.map((b) => [b.user_id, b.balance]));
    return guests.map((g) => byId.get(g.user_id) ?? 0);
  }, [balances, guests]);
  const names = useMemo(() => new Map(balances.map((b) => [b.user_id, b.user_name])), [balances]);
  const nameOf = (id: string) => guests.find((g) => g.user_id === id)?.short ?? names.get(id) ?? "";
  const latest = useRef(directDebts);
  useEffect(() => () => clearTimeout(putBack.current), []);

  /** Bring the coins in line with the debts: one pile flies when one debt changed, otherwise everything is laid out again. */
  const settleCoins = useCallback(
    (table: TableScene) => {
      if (flying.current) return;
      const debts = latest.current;
      const next = coinNets(debts, guests, plan.current.unit);
      const move = coinMove(shown.current, next);
      const unchanged = next.every((n, i) => n === shown.current[i]);
      if (unchanged) return;
      clearTimeout(putBack.current);
      if (move && table.pile(move.from) > move.amount) {
        flying.current = true;
        table.aim([]);
        table.transfer(move.from, move.to, move.amount, (landed) => {
          if (landed < move.amount) return;
          flying.current = false;
          shown.current = next;
          if (next.every((n) => n === 0) && !latest.current.length) table.celebrate();
          setLandings((n) => n + 1);
        });
        return;
      }
      plan.current = planCoins(debts, guests);
      shown.current = coinNets(debts, guests, plan.current.unit);
      table.setTable(shown.current, groupLooks(guests.length), { even: plan.current.even, seated: true });
    },
    [guests],
  );

  const seatPeople = useCallback(
    (table: TableScene) => {
      flying.current = false;
      plan.current = planCoins(latest.current, guests);
      shown.current = coinNets(latest.current, guests, plan.current.unit);
      table.setTable(shown.current, groupLooks(guests.length), { even: plan.current.even });
      if (!latest.current.length) table.celebrate();
    },
    [guests],
  );
  const { slotRef, pillsRef, sceneRef, live, seatNear } = useTableScene({ meal, calm, onReady: seatPeople, onFail: () => setFailed(true) });

  useEffect(() => {
    latest.current = directDebts;
    if (sceneRef.current) settleCoins(sceneRef.current);
  }, [directDebts, landings, sceneRef, settleCoins]);

  const pay = async (toUserId: string) => {
    if (waiting || isMarkingPaid) return;
    setPicked(null);
    setWaiting(true);
    const recorded = await onMarkPaid(toUserId);
    setWaiting(false);
    // Recorded: the pile stays in the air until the refreshed debts send it across. Otherwise it goes back.
    if (!recorded) sceneRef.current?.release();
    else putBack.current = setTimeout(() => sceneRef.current?.release(), 4000);
  };

  // ---- pointer: only the viewer's own coins can be picked up ----
  const anyone = useCallback(() => true, []);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const keepFinger = (e: TouchEvent) => {
      if (seatNear(e.touches[0].clientX, e.touches[0].clientY, anyone) !== null) e.preventDefault();
    };
    element.addEventListener("touchstart", keepFinger, { passive: false });
    return () => element.removeEventListener("touchstart", keepFinger);
  }, [anyone, seatNear]);

  const look = (seat: number) => {
    const next = picked === seat ? null : seat;
    setPicked(next);
    sceneRef.current?.aim(next === null ? [] : [next]);
  };
  const canPay = (seat: number) => mine.some((d) => d.to === guests[seat].user_id);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (waiting || flying.current || e.button) return;
    const pill = (e.target as HTMLElement).closest<HTMLElement>("[data-seat]");
    const seat = pill ? Number(pill.dataset.seat) : seatNear(e.clientX, e.clientY, anyone);
    if (seat === null) {
      if (picked !== null) look(picked);
      return;
    }
    drag.current = { seat, x: e.clientX, y: e.clientY, lifted: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const table = sceneRef.current;
    if (!table) return;
    if (!d) {
      const canGrab = mine.length > 0 && !waiting && seatNear(e.clientX, e.clientY, (i) => i === 0) !== null;
      e.currentTarget.style.cursor = canGrab ? "grab" : "";
      return;
    }
    if (!d.lifted) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
      if (d.seat !== 0 || !mine.length) {
        table.refuse(d.seat);
        drag.current = null;
        return;
      }
      clearTimeout(putBack.current);
      d.lifted = true;
      setPicked(null);
      setHolding(true);
      const coins = mine.reduce((sum, debt) => sum + coinsFor(debt.amount, plan.current.unit), 0);
      table.lift(0, Math.min(coins, table.pile(0) - 1));
      table.aim(guests.flatMap((_, i) => (canPay(i) ? [i] : [])));
    }
    e.currentTarget.style.cursor = "grabbing";
    table.move(e.clientX, e.clientY - (e.pointerType === "touch" ? 26 : 8));
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    e.currentTarget.style.cursor = "";
    if (!d) return;
    if (!d.lifted) {
      if (e.type === "pointerup") look(d.seat);
      return;
    }
    setHolding(false);
    sceneRef.current?.aim([]);
    const to = e.type === "pointerup" ? seatNear(e.clientX, e.clientY, canPay, 1.7) : null;
    if (to === null) sceneRef.current?.release();
    else void pay(guests[to].user_id);
  };

  // ---- words ----
  const stateOf = (seat: number) => {
    const net = nets[seat];
    // Exact sums only where the viewer is one side; for the rest the lean of the table says enough.
    if (seat === 0 && net) return t(net < 0 ? "groups.table.youOwe" : "groups.table.youGet", { amount: money(Math.abs(net)) });
    return t(net < 0 ? "groups.table.owes" : net > 0 ? "groups.table.waits" : "groups.table.even");
  };
  const pickedId = picked ? guests[picked].user_id : null;
  const owedByPicked = toMe.find((d) => d.from === pickedId);
  const owedToPicked = mine.find((d) => d.to === pickedId);
  const line = () => {
    if (waiting) return t("groups.table.recording");
    if (holding) return t("groups.table.holding", { names: mine.map((d) => nameOf(d.to)).join(", ") });
    if (picked) {
      const name = guests[picked].short;
      if (owedByPicked) return t("groups.table.owesYou", { name, amount: money(owedByPicked.amount) });
      if (owedToPicked) return t("groups.table.youOweName", { name, amount: money(owedToPicked.amount) });
      const net = nets[picked];
      return t(net < 0 ? "groups.table.owesOthers" : net > 0 ? "groups.table.waitsOthers" : "groups.table.isEven", { name });
    }
    if (!directDebts.length) return t("groups.table.allEven");
    if (failed) return mine.length ? t("groups.table.payHintPlain") : "";
    if (mine.length) return t("groups.table.payHint", { names: mine.map((d) => nameOf(d.to)).join(", ") });
    return t(toMe.length ? "groups.table.remindHint" : "groups.table.youAreDone");
  };

  return (
    <div className="flex flex-col gap-3">
      {failed ? null : (
        <div
          ref={stage}
          data-vaul-no-drag
          className="relative -mx-4 h-[min(350px,44dvh)] touch-pan-y select-none sm:mx-0"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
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
            {guests.map((guest, i) => {
              const net = nets[i];
              const crowded = guests.length > 6 && i > 0;
              return (
                <button
                  key={guest.user_id}
                  type="button"
                  data-seat={i}
                  ref={(element) => {
                    pillsRef.current[i] = element;
                  }}
                  // Pointers go through the stage; this is for keyboards and screen readers.
                  onClick={(e) => e.detail === 0 && look(i)}
                  aria-label={`${i ? guest.short : t("debts.you", "You")}, ${stateOf(i)}`}
                  aria-pressed={picked === i}
                  className={cn(
                    "pointer-events-auto absolute left-0 top-0 inline-flex h-7 max-w-44 touch-none items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-2.5 text-xs font-semibold shadow-sm after:absolute after:-inset-2",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    picked === i && "border-primary",
                  )}
                >
                  <span className="truncate">{i ? guest.short : t("debts.you", "You")}</span>
                  <span className={cn("tabular-nums", net ? getOweStatusColors(net < 0 ? "owe" : "owed").text : "text-primary")}>
                    {crowded ? (net < 0 ? "−" : net > 0 ? "+" : "✓") : stateOf(i)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p aria-live="polite" className="min-h-[3em] text-balance text-center text-sm">
        {line()}
      </p>
      {owedByPicked ? (
        <Button
          variant="outline"
          className="mx-auto h-10"
          disabled={isReminding}
          onClick={() => void remind(owedByPicked.from, nameOf(owedByPicked.from))}
        >
          {t("debts.remind", "Remind")}
        </Button>
      ) : null}
      {mine.length > 0 ? (
        <ul className="space-y-2">
          {mine.map((debt) => (
            <li key={debt.to} className="flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium">{nameOf(debt.to)}</span>
              <span className={cn("font-semibold tabular-nums", getOweStatusColors("owe").text)}>{money(debt.amount)}</span>
              <Button size="sm" className="min-h-9" disabled={waiting || isMarkingPaid} onClick={() => void pay(debt.to)}>
                {t("debts.iPaid", "I paid")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {balances.length > guests.length ? (
        <p className="text-center text-xs text-muted-foreground">
          {t("groups.table.notSeated", { count: balances.length - guests.length })}
        </p>
      ) : null}
    </div>
  );
}

export default function GroupTableSheet({
  open,
  onOpenChange,
  groupName,
  ...table
}: GroupTableProps & { open: boolean; onOpenChange: (open: boolean) => void; groupName: string }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("groups.table.title", { name: groupName })} keepOpenForToasts>
      <GroupTable {...table} />
    </BottomSheet>
  );
}
