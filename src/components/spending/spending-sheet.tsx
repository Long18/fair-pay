import { useTranslation } from "react-i18next";
import { formatCurrency } from "@/lib/locale-utils";
import { cn } from "@/lib/utils";
import { CategoryMark, SHEET, categoryPaper, paperStyle } from "./paper";
import { sumOf, type CategorySpending } from "./spending";
import { useCategoryName } from "./use-category-name";

/** Narrower pieces than this share cannot be read or tapped, so they go together. */
const SMALLEST_PIECE = 0.07;
const PIECE = "grid min-w-0 cursor-pointer place-items-center overflow-hidden outline-none transition-[filter] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white";

interface SpendingSheetProps {
  categories: CategorySpending[];
  total: number;
  onChoose: (categoryId: string) => void;
}

/** One sheet, cut into a piece per category as wide as its share. */
export function SpendingSheet({ categories, total, onChoose }: SpendingSheetProps) {
  const { t } = useTranslation();
  const nameOf = useCategoryName();
  const small = categories.filter((category) => category.sum / total < SMALLEST_PIECE);
  // A single small one keeps its own colour
  const rest = small.length > 1 ? small : [];
  const restSum = sumOf(rest.flatMap((category) => category.items));

  return (
    <div role="group" aria-label={t("spending.shareByCategory", "Share of each category")} className={cn("flex gap-[3px] overflow-hidden bg-white", SHEET)}>
      {categories.filter((category) => !rest.includes(category)).map((category) => {
        const percent = (category.sum / total) * 100;
        const name = nameOf(category.id);
        return (
          <button
            key={category.id}
            type="button"
            title={`${name}: ${formatCurrency(category.sum, "VND")}`}
            aria-label={`${name}, ${formatCurrency(category.sum, "VND")}, ${Math.round(percent)}%`}
            onClick={() => onChoose(category.id)}
            className={PIECE}
            style={{ ...categoryPaper(category.id), flex: `${category.sum} 1 0` }}
          >
            <CategoryMark
              category={category.id}
              className={percent > 30 ? "size-16 sm:size-20" : percent > 14 ? "size-8 sm:size-12" : "size-5 sm:size-9"}
            />
          </button>
        );
      })}
      {rest.length ? (
        <button
          type="button"
          title={`${t("spending.smallCategories", { count: rest.length, defaultValue: "{{count}} small categories" })}: ${formatCurrency(restSum, "VND")}`}
          aria-label={t("spending.smallCategories", { count: rest.length, defaultValue: "{{count}} small categories" })}
          onClick={() => onChoose(rest[0].id)}
          className={cn(PIECE, "text-sm font-bold text-white")}
          style={{ ...paperStyle("grey"), flex: `${restSum} 1 0` }}
        >
          +{rest.length}
        </button>
      ) : null}
    </div>
  );
}
