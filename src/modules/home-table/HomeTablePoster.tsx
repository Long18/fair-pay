import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import "./home-table.css";

/** The slot the table lives in. Same size before and after the 3D arrives, so nothing jumps. */
export const HOME_TABLE_STAGE =
  "relative -mx-4 h-[min(88vw,420px)] touch-pan-y select-none sm:mx-0 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:h-auto lg:min-h-[600px]";
export const HOME_TABLE_PLAY = "flex w-full flex-col items-center gap-2.5 text-center lg:mt-6 lg:items-start lg:text-left";

/** Still picture of the table: first paint, and all there is on weak devices. */
export function HomeTablePoster({ hidden = false }: { hidden?: boolean }) {
  const { t } = useTranslation();
  const image = "home-table-fade absolute inset-0 size-full object-contain transition-opacity duration-500";
  return (
    <picture className={cn("transition-opacity duration-500", hidden && "opacity-0")} aria-hidden={hidden}>
      <img
        src="/assets/home-table/poster-light.webp"
        alt={t("guest.table.posterAlt", "Friends around a dinner table")}
        width={680}
        height={640}
        fetchPriority="high"
        className={cn(image, "dark:hidden")}
      />
      <img src="/assets/home-table/poster-dark.webp" alt="" width={680} height={640} loading="lazy" className={cn(image, "hidden dark:block")} />
    </picture>
  );
}
