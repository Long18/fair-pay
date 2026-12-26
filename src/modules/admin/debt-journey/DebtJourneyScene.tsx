import { createContext, useContext, useMemo, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { BalanceExpandPanel } from "@/components/dashboard/balance/balance-expand-panel";
import { BALANCE_EXPAND_INSET_CARD, BALANCE_TABLE_GLASS_PANEL } from "@/components/dashboard/balance/balance-table-surface";
import { BreakdownExpenseRow } from "@/components/debts/breakdown-expense-row";
import { DebtFilterTabs } from "@/components/debts/debt-filter-tabs";
import { DebtMonthGroup } from "@/components/debts/debt-month-group";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ArrowRightIcon, BellIcon, CheckCircle2Icon, ChevronDownIcon, ChevronLeftIcon, ScaleIcon, UserIcon } from "@/components/ui/icons";
import { UserAvatar } from "@/components/user-display";
import { formatCompactAmount, formatExpenseDay } from "@/lib/debt-row-format";
import { formatCurrency, formatDate, formatNumber } from "@/lib/locale-utils";
import { getOweStatusColors } from "@/lib/status-colors";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "@/modules/expenses/components/category-icon";
import { isSameScene, type Scene } from "./flow";
import { toBalances, type Balance, type Debt } from "./ledger";
import type { JourneySource } from "./use-debt-journey";
import type { JourneyText } from "./use-journey-text";

/** Same cap as the quick look on the home screen. */
const QUICK_LOOK_ROWS = 5;
const noop = () => {};

interface SceneContextValue {
  /** Shows another screen. Nothing else in here reacts to a click. */
  go: (scene: Scene) => void;
  /** The screen this person opened next, so the spot they tapped can be marked. */
  tapped: Scene | null;
  personName: string;
  text: JourneyText;
  source: JourneySource;
}

const SceneContext = createContext<SceneContextValue | null>(null);

function useScene() {
  const value = useContext(SceneContext);
  if (!value) throw new Error("useScene needs SceneView");
  return value;
}

interface HotspotProps {
  to: Scene;
  label: string;
  className?: string;
  children: ReactNode;
}

/** A spot that leads to another screen. Its content is inert, so it can never pay, remind or record anything. */
function Hotspot({ to, label, className, children }: HotspotProps) {
  const { go, tapped, personName, text } = useScene();
  const isTapped = !!tapped && isSameScene(tapped, to);
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    go(to);
  };
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={isTapped ? text.t("tappedBy", { label, name: personName }) : label}
      data-hotspot={isTapped ? "tapped" : ""}
      onClick={() => go(to)}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative cursor-pointer outline-none transition-colors hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        className,
      )}
    >
      <div inert>{children}</div>
      {isTapped ? <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-inset ring-primary" /> : null}
    </div>
  );
}

function PersonAvatar({ id, size, className }: { id: string; size: "md" | "lg"; className?: string }) {
  const { source, text } = useScene();
  return <UserAvatar user={{ full_name: text.name(id), avatar_url: source.people.get(id)?.avatar_url ?? null }} size={size} className={className} />;
}

function LoadError() {
  const { t } = useTranslation();
  return (
    <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
      {t("dashboard.errorLoadingDebts")}
    </div>
  );
}

function BalanceRow({ balance, debts, isOpen, isFirst, isLast }: { balance: Balance; debts: Debt[]; isOpen: boolean; isFirst: boolean; isLast: boolean }) {
  const { t, i18n } = useTranslation();
  const { text } = useScene();
  const id = balance.counterparty;
  const name = text.name(id);
  const owes = balance.net < 0;
  const open = debts.filter((debt) => debt.counterparty === id && debt.expense.currency === balance.currency && debt.remaining > 0);

  return (
    <div className={cn(isOpen && "bg-muted/50", isFirst && "rounded-t-xl", isLast && "rounded-b-xl")}>
      <Hotspot
        to={isOpen ? { view: "home" } : { view: "home", open: id }}
        label={text.t(isOpen ? "go.closeRow" : "go.openRow", { name })}
        className={cn(isFirst && "rounded-t-xl", isLast && !isOpen && "rounded-b-xl")}
      >
        <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
          <PersonAvatar id={id} size="lg" className={cn(isOpen && "ring-2 ring-primary/25 ring-offset-2 ring-offset-background")} />
          <div className="min-w-0 flex-1">
            <p className="typography-row-title truncate">{name}</p>
            <p className="typography-metadata mt-0.5 truncate">
              <span className="text-foreground/80">{t(owes ? "dashboard.youOwe" : "dashboard.userOwesYou")}</span> ·{" "}
              {t("dashboard.unpaidCount", { count: balance.openCount })}
            </p>
          </div>
          <span className={cn("typography-amount-prominent tabular-nums", getOweStatusColors(owes ? "owe" : "owed").text)}>
            {owes ? "-" : "+"}
            {formatCurrency(Math.abs(balance.net), balance.currency)}
          </span>
          <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }} className="inline-flex">
            <ChevronDownIcon className="size-4 text-muted-foreground" />
          </motion.span>
        </div>
      </Hotspot>
      <BalanceExpandPanel isExpanded={isOpen} contentClassName="px-4 py-3">
        <div className="space-y-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t("dashboard.unpaidWithUser", { count: open.length })}</p>
          <div className={cn(BALANCE_EXPAND_INSET_CARD, "divide-y divide-border/30")}>
            {open.slice(0, QUICK_LOOK_ROWS).map((debt) => (
              <Hotspot
                key={debt.splitId}
                to={{ view: "expense", id: debt.expenseId }}
                label={text.t("go.expense", { title: debt.expense.title })}
                className="first:rounded-t-lg last:rounded-b-lg"
              >
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <CategoryIcon category={debt.expense.category} size="sm" className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{debt.expense.title}</p>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                      {formatExpenseDay(debt.expense.date, i18n.language)} ·{" "}
                      {t("debts.expenseTotal", { amount: formatCompactAmount(debt.expense.total, debt.expense.currency) })}
                    </p>
                  </div>
                  <span className={cn("text-sm font-semibold tabular-nums", getOweStatusColors(debt.direction === "i_owe" ? "owe" : "owed").text)}>
                    {debt.direction === "i_owe" ? "-" : "+"}
                    {formatCurrency(debt.remaining, debt.expense.currency)}
                  </span>
                </div>
              </Hotspot>
            ))}
          </div>
          <Hotspot to={{ view: "debt", with: id }} label={text.t("go.debt", { name })} className="rounded-lg">
            <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9 w-full justify-between px-3")}>
              {open.length > QUICK_LOOK_ROWS ? t("dashboard.viewAllUnpaid", { count: open.length }) : t("dashboard.viewFullBreakdown")}
              <ArrowRightIcon className="h-4 w-4" />
            </span>
          </Hotspot>
        </div>
      </BalanceExpandPanel>
    </div>
  );
}

function HomeScene({ scene, debts }: { scene: Extract<Scene, { view: "home" }>; debts: Debt[] }) {
  const { t } = useTranslation();
  const balances = toBalances(debts);
  if (scene.failed) return <LoadError />;
  if (!balances.length) {
    return (
      <section className={BALANCE_TABLE_GLASS_PANEL}>
        <Empty className="border-0 py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCircle2Icon className="size-5 text-status-success-foreground" />
            </EmptyMedia>
            <EmptyTitle>{t("dashboard.debtFreeTitle")}</EmptyTitle>
            <EmptyDescription>{t("dashboard.debtFreeDescription")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    );
  }
  return (
    <section className={cn(BALANCE_TABLE_GLASS_PANEL, "divide-y divide-border/40")}>
      {balances.map((balance, index) => (
        <BalanceRow
          key={`${balance.counterparty}|${balance.currency}`}
          balance={balance}
          debts={debts}
          isOpen={scene.open === balance.counterparty}
          isFirst={index === 0}
          isLast={index === balances.length - 1}
        />
      ))}
    </section>
  );
}

function sum(debts: Debt[], direction: Debt["direction"]) {
  return debts.reduce((total, debt) => (debt.direction === direction ? total + debt.remaining : total), 0);
}

function DebtScene({ scene, debts }: { scene: Extract<Scene, { view: "debt" }>; debts: Debt[] }) {
  const { t } = useTranslation();
  const { text, tapped } = useScene();
  if (scene.failed) return <LoadError />;

  const name = text.name(scene.with);
  const all = debts.filter((debt) => debt.counterparty === scene.with);
  const open = all.filter((debt) => debt.remaining > 0);
  const rows = scene.tab === "all" ? all : scene.tab === "settled" ? all.filter((debt) => debt.remaining === 0) : open;
  const months = [...new Set(rows.map((debt) => debt.expense.date.slice(0, 7)))];
  const currency = all[0]?.expense.currency ?? "VND";
  const iOwe = sum(open, "i_owe");
  const theyOwe = sum(open, "they_owe");
  const net = theyOwe - iOwe;
  const owes = net < 0;
  const unfiltered: Scene = { view: "debt", with: scene.with };
  const isOtherFilter = tapped?.view === "debt" && tapped.with === scene.with && !tapped.paid && !isSameScene(tapped, scene);
  const filterTarget: Scene = isOtherFilter ? tapped : scene.tab ? unfiltered : { ...unfiltered, tab: "all" };

  return (
    <section className={BALANCE_TABLE_GLASS_PANEL}>
      <div className="flex flex-col items-center border-b border-border/60 px-4 pb-5 pt-4 text-center">
        <PersonAvatar id={scene.with} size="lg" className="size-12 ring-2 ring-border/40" />
        <p className="mt-2 text-base font-semibold">{name}</p>
        {net ? (
          <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            {t(owes ? "debts.heroYouOwe" : "debts.heroTheyOwe", { name })}
          </p>
        ) : null}
        <p className={cn("mt-2 text-4xl font-bold tabular-nums tracking-tight", owes ? "text-semantic-negative" : "text-semantic-positive")}>
          {net ? (owes ? "−" : "+") : ""}
          {formatCurrency(Math.abs(net), currency)}
        </p>
        {iOwe > 0 && theyOwe > 0 ? (
          <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
            {t("debts.youOweShort")} {formatCurrency(iOwe, currency)} · {t("debts.owesYouShort")} {formatCurrency(theyOwe, currency)}
          </p>
        ) : null}
        {owes ? (
          <Hotspot to={{ view: "debt", with: scene.with, paid: true }} label={text.t("go.paid")} className="mt-4 w-full max-w-60 rounded-md">
            <span className={cn(buttonVariants(), "h-10 w-full")}>
              <CheckCircle2Icon className="h-4 w-4" />
              {t("debts.iPaid")}
            </span>
          </Hotspot>
        ) : null}
        {net > 0 ? (
          <span inert className={cn(buttonVariants(), "mt-4 h-10 w-full max-w-60")}>
            <BellIcon className="h-4 w-4" />
            {t("debts.remind")}
          </span>
        ) : null}
      </div>
      <Hotspot to={filterTarget} label={text.t("go.filter")} className="border-b border-border/60 px-3 py-2.5">
        <DebtFilterTabs
          activeTab={scene.tab ?? "unsettled"}
          onTabChange={noop}
          counts={{ all: all.length, unsettled: open.length, settled: all.length - open.length }}
        />
      </Hotspot>
      {months.length ? (
        <div className="divide-y divide-border/60">
          {months.map((month) => {
            const inMonth = rows.filter((debt) => debt.expense.date.startsWith(month));
            return (
              <DebtMonthGroup
                key={month}
                monthKey={month}
                netAmount={inMonth.reduce((total, debt) => total + (debt.direction === "i_owe" ? -debt.share : debt.share), 0)}
                currency={currency}
                settledCount={0}
              >
                {inMonth.map((debt) => (
                  <Hotspot key={debt.splitId} to={{ view: "expense", id: debt.expenseId }} label={text.t("go.expense", { title: debt.expense.title })}>
                    <BreakdownExpenseRow
                      id={debt.expenseId}
                      splitId={debt.splitId}
                      description={debt.expense.title}
                      amount={debt.expense.total}
                      currency={debt.expense.currency}
                      expenseDate={debt.expense.date}
                      myShare={debt.share}
                      settledAmount={debt.paid}
                      direction={debt.direction}
                      paidByName={debt.direction === "i_owe" ? name : t("debts.you")}
                      status={debt.status}
                      isSettled={debt.status === "paid"}
                      settledAt={debt.paidAt}
                      isSelected={false}
                      isSelectable={debt.direction === "i_owe"}
                      onSelectChange={noop}
                    />
                  </Hotspot>
                ))}
              </DebtMonthGroup>
            );
          })}
        </div>
      ) : (
        <Empty className="border-0 py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScaleIcon className="h-8 w-8" />
            </EmptyMedia>
            <EmptyTitle>{t(scene.tab === "settled" ? "debts.noSettledExpenses" : "debts.allClear")}</EmptyTitle>
            <EmptyDescription>{t("debts.noExpensesInFilter")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </section>
  );
}

interface ExpenseSceneProps {
  scene: Extract<Scene, { view: "expense" }>;
  debts: Debt[];
  personId: string;
  at: number;
}

function ExpenseScene({ scene, debts, personId, at }: ExpenseSceneProps) {
  const { t } = useTranslation();
  const { source, text } = useScene();
  const expense = source.ledger.expenseAt(scene.id, at);
  const splits = source.ledger.splitsAt(scene.id, at);
  if (scene.failed) return <LoadError />;
  if (!expense) {
    return <p className="rounded-lg border border-border/60 bg-card p-4 text-sm text-muted-foreground">{text.t("unknownExpense")}</p>;
  }

  const own = debts.filter((debt) => debt.expenseId === scene.id);
  const position = own.reduce((total, debt) => total + (debt.direction === "i_owe" ? -debt.remaining : debt.remaining), 0);
  const isPaid = (split: (typeof splits)[number]) =>
    split.person === expense.payer_id
      || own.some((debt) => debt.splitId === split.id && debt.remaining === 0)
      || Number(split.share) - Number(split.paid) <= 0.01;
  const back = own[0]?.counterparty;

  return (
    <div className="space-y-3">
      {back ? (
        <Hotspot to={{ view: "debt", with: personId === expense.payer_id ? back : expense.payer_id }} label={text.t("go.back")} className="w-fit rounded-md">
          <span className="flex h-8 items-center gap-1 pr-2 text-sm text-muted-foreground">
            <ChevronLeftIcon className="size-4" />
            {t("common.back")}
          </span>
        </Hotspot>
      ) : null}
      <section className="rounded-xl border border-border/60 bg-card p-4">
        <div className="flex items-center gap-2.5">
          <CategoryIcon category={expense.category} size="sm" />
          <h3 className="min-w-0 break-words text-xl font-bold leading-tight">{expense.title}</h3>
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">{formatDate(expense.date, { year: "numeric", month: "long", day: "numeric" })}</p>
        <div className="mt-4 grid grid-cols-2 gap-4 rounded-xl border border-border/60 bg-muted/20 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <PersonAvatar id={expense.payer_id} size="lg" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{t("expenses.paidBy")}</p>
              <p className="truncate font-medium">{text.name(expense.payer_id)}</p>
            </div>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-xs text-muted-foreground">{t("expenses.totalAmount")}</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums text-primary">
              {formatNumber(expense.total)} <span className="text-sm font-medium text-muted-foreground">{expense.currency}</span>
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/30 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <UserIcon className="h-4 w-4 text-muted-foreground" />
            {t("expense.yourPosition")}
          </p>
          <span
            className={cn(
              "text-lg font-semibold tabular-nums text-muted-foreground",
              position < 0 && "text-semantic-negative",
              position > 0 && "text-semantic-positive",
            )}
          >
            {position < 0 ? "-" : position > 0 ? "+" : ""}
            {formatCurrency(Math.abs(position), expense.currency)}
          </span>
        </div>
        {position < 0 ? (
          <Hotspot to={{ view: "expense", id: scene.id, paid: true }} label={text.t("go.paid")} className="mt-3 rounded-md">
            <span className={cn(buttonVariants(), "h-10 w-full")}>
              <CheckCircle2Icon className="h-4 w-4" />
              {t("debts.iPaid")}
            </span>
          </Hotspot>
        ) : null}
      </section>
      <section className="overflow-hidden rounded-xl border border-border/60 bg-card">
        <p className="flex items-center gap-2 border-b border-border/60 px-4 py-3 text-base font-semibold">
          {t("expenses.splitDetails")}
          <Badge variant="secondary" className="h-6 rounded-md px-2 text-xs">{splits.length}</Badge>
        </p>
        <ul className="divide-y divide-border/60">
          {[...splits].sort((a, b) => Number(b.person === personId) - Number(a.person === personId)).map((split) => (
            <li key={split.id} className={cn("flex items-center gap-3 px-4 py-2.5", split.person === personId && "bg-primary/5")}>
              <PersonAvatar id={split.person} size="md" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {text.name(split.person)}
                {split.person === personId ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">({t("common.you")})</span> : null}
              </span>
              {isPaid(split) ? <Badge variant="secondary" className="font-normal">{t("debts.filterSettled")}</Badge> : null}
              <span className="text-sm font-semibold tabular-nums">{formatNumber(Number(split.share))}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

interface SceneViewProps extends SceneContextValue {
  scene: Scene;
  debts: Debt[];
  personId: string;
  at: number;
}

/** One Fairpay screen drawn from data already in memory, so showing it never loads anything. */
export function SceneView({ scene, debts, personId, at, go, tapped, personName, text, source }: SceneViewProps) {
  const context = useMemo(() => ({ go, tapped, personName, text, source }), [go, tapped, personName, text, source]);
  return (
    <SceneContext value={context}>
      {scene.view === "home" ? <HomeScene scene={scene} debts={debts} /> : null}
      {scene.view === "debt" ? <DebtScene scene={scene} debts={debts} /> : null}
      {scene.view === "expense" ? <ExpenseScene scene={scene} debts={debts} personId={personId} at={at} /> : null}
    </SceneContext>
  );
}
