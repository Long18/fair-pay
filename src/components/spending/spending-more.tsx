import { lazy, Suspense, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ChevronRightIcon } from "@/components/ui/icons";
import { LoadingBeam } from "@/components/ui/loading-beam";
import { useMySpending } from "@/hooks/analytics/use-my-spending";
import { cn } from "@/lib/utils";
import { BudgetSection, CategoriesTemplatesSection } from "@/modules/budgets";
import { byCategory, rangeOf } from "./spending";

const PondGamesPanel = lazy(() => import("@/components/pond-hero").then((m) => ({ default: m.PondGamesPanel })));

/** Budgets are kept per calendar month, whatever period the page shows. */
function ThisMonthBudgets() {
  const { t } = useTranslation();
  const { data, isPending, isError } = useMySpending(rangeOf("this_month"));
  if (isPending) return <LoadingBeam text={t("common.loading", "Loading…")} />;
  // Without the real spending every budget would read as untouched
  if (isError) return <p role="alert" className="py-2 text-sm text-muted-foreground">{t("spending.loadErrorHint", "Check your connection and try again. Your expenses are safe.")}</p>;
  return <BudgetSection actuals={byCategory(data.items).map(({ id, sum }) => ({ category: id, amount: sum }))} />;
}

const ROW = "flex min-h-14 w-full cursor-pointer items-center gap-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className={ROW}>
        <span className="font-medium text-foreground">{label}</span>
        <span className="ml-auto text-xs text-muted-foreground">{hint}</span>
        <ChevronRightIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} />
      </button>
      {isOpen ? <div className="pb-4">{children}</div> : null}
    </div>
  );
}

export function SpendingMore() {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("spending.more", "More")} className="mt-8 divide-y divide-border/60 border-t border-border/60">
      <Link to="/" className={ROW}>
        <span className="font-medium text-foreground">{t("spending.balances", "Balance with each person")}</span>
        <span className="ml-auto text-xs text-muted-foreground">{t("spending.balancesHint", "On Home")}</span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      <Row label={t("spending.budgets", "Budgets by category")} hint={t("spending.budgetsHint", "Set a limit for each month")}>
        <ThisMonthBudgets />
      </Row>
      <Row label={t("spending.templates", "Categories and expense templates")}>
        <CategoriesTemplatesSection />
      </Row>
      <Row label={t("analytics.games", "Play corner")}>
        <Suspense fallback={<LoadingBeam text={t("common.loading", "Loading…")} />}>
          <PondGamesPanel />
        </Suspense>
      </Row>
    </nav>
  );
}
