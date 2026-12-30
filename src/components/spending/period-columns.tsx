import { useTranslation } from "react-i18next";
import { formatCurrency } from "@/lib/locale-utils";
import { categoryPaper } from "./paper";
import { shortMoney, type SpendingColumn } from "./spending";
import { useCategoryName } from "./use-category-name";

const TALLEST = 144;

export function PeriodColumns({ columns }: { columns: SpendingColumn[] }) {
  const { i18n } = useTranslation();
  const vi = !!i18n.language?.startsWith("vi");
  const nameOf = useCategoryName();
  const top = Math.max(...columns.map((column) => column.sum), 1);

  return (
    // A year of months is wider than a phone; it scrolls here instead of moving the page
    <div className="-mx-1 mt-4 overflow-x-auto px-1 pb-3">
      <div className="grid h-52 gap-3 sm:gap-5" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(2.75rem, 1fr))` }}>
        {columns.map((column) => (
          <div
            key={column.label}
            className="flex min-w-0 flex-col justify-end text-center"
            title={column.categories.map((category) => `${nameOf(category.id)}: ${formatCurrency(category.sum, "VND")}`).join("\n")}
          >
            <span className="mb-1.5 text-sm font-semibold tabular-nums text-foreground">{column.sum ? shortMoney(column.sum, vi) : "0"}</span>
            {column.sum ? (
              <div
                aria-hidden
                className="flex flex-col gap-[2px] overflow-hidden rounded-[4px] border-[3px] border-white bg-white shadow-[0_4px_10px_rgba(8,40,38,.2)]"
                style={{ height: Math.max(14, (column.sum / top) * TALLEST) }}
              >
                {column.categories.map((category) => (
                  <div key={category.id} style={{ ...categoryPaper(category.id, 420), flex: `${category.sum} 1 0` }} />
                ))}
              </div>
            ) : (
              <div aria-hidden className="h-[3px] rounded bg-border" />
            )}
            <span className="mt-2 whitespace-nowrap text-xs text-muted-foreground">{column.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
