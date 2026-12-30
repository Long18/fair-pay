import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ChevronDownIcon } from "@/components/ui/icons";
import { formatCurrency } from "@/lib/locale-utils";
import { cn } from "@/lib/utils";
import { CategoryMark, categoryPaper } from "./paper";
import { shortMoney, type CategorySpending } from "./spending";
import { useCategoryName } from "./use-category-name";

interface CategoryListProps {
  categories: CategorySpending[];
  total: number;
  /** Monthly budget by category. Empty when the period is not one whole month. */
  budgets: Map<string, number>;
  openId: string | null;
  onOpenChange: (categoryId: string | null) => void;
}

export const categoryRowId = (categoryId: string) => `spending-${categoryId}`;

export function CategoryList({ categories, total, budgets, openId, onOpenChange }: CategoryListProps) {
  const { t, i18n } = useTranslation();
  const vi = !!i18n.language?.startsWith("vi");
  const nameOf = useCategoryName();

  return (
    <div className="mt-1 divide-y divide-border/60">
      {categories.map((category) => {
        const isOpen = openId === category.id;
        const budget = budgets.get(category.id);
        const left = (budget ?? 0) - category.sum;
        return (
          <div key={category.id} id={categoryRowId(category.id)} className="scroll-m-24">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => onOpenChange(isOpen ? null : category.id)}
              className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-lg py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className="grid h-11 w-16 shrink-0 place-items-center rounded-[3px] border-[3px] border-white shadow-[0_2px_7px_rgba(8,40,38,.25)]"
                style={categoryPaper(category.id, 340)}
              >
                <CategoryMark category={category.id} className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">{nameOf(category.id)}</span>
                <span className="block text-xs text-muted-foreground">
                  {t("spending.itemsAndShare", { count: category.items.length, percent: Math.round((category.sum / total) * 100), defaultValue: "{{count}} items, {{percent}}%" })}
                  {budget !== undefined ? (
                    <span className={cn("block sm:inline", left < 0 && "font-medium text-semantic-negative")}>
                      <span className="hidden sm:inline">. </span>
                      {left < 0
                        ? t("spending.overBudget", { amount: shortMoney(-left, vi), defaultValue: "{{amount}} over budget" })
                        : t("spending.budgetLeft", { amount: shortMoney(left, vi), defaultValue: "{{amount}} of budget left" })}
                    </span>
                  ) : null}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{formatCurrency(category.sum, "VND")}</span>
              <ChevronDownIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
            </button>
            {isOpen ? (
              <ul className="pb-3 pl-[76px] pr-7">
                {category.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/expenses/show/${item.id}`}
                      className="flex justify-between gap-3 rounded py-1.5 text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0 break-words text-foreground">
                        {item.title}
                        <span className="ml-2 text-xs text-muted-foreground">{item.date.slice(8)}/{item.date.slice(5, 7)}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{formatCurrency(item.share, "VND")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
