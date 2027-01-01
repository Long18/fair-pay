import type { CSSProperties, ReactNode } from "react";
import { categoryLook } from "../../../api/_lib/og-card-model";
import type { OgIcon, OgInk } from "../../../api/_lib/og-card-model";
import { OG_ICONS } from "../../../api/_lib/og-icons";
import { sheetSvg } from "../../../api/_lib/og-sheet";
import { cn } from "@/lib/utils";

const sheets = new Map<OgInk, string>();

/** The printed paper of the link previews, so a category has one colour everywhere. */
export function paperStyle(ink: OgInk, size = 760): CSSProperties {
  let image = sheets.get(ink);
  if (!image) {
    image = `url("data:image/svg+xml;base64,${btoa(sheetSvg({ id: `chi-${ink}`, ink, height: 420, cuts: [], iconTop: 0, iconScale: 0 }))}")`;
    sheets.set(ink, image);
  }
  // Light from above over the print, as on the app icon
  return { backgroundImage: `linear-gradient(rgb(255 255 255 / 0.22), transparent 55%), ${image}`, backgroundSize: `auto, ${size}px auto`, backgroundPosition: "0 0, center 30%" };
}

export const categoryPaper = (category: string, size?: number) => paperStyle(categoryLook(category).ink, size);

export function CategoryMark({ category, className }: { category: string; className?: string }) {
  const icon: OgIcon = categoryLook(category).icon;
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={className}
      fill="none"
      stroke="#fff"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      // Fixed drawings from our own code, never user text
      dangerouslySetInnerHTML={{ __html: OG_ICONS[icon] }}
    />
  );
}

export const SHEET = "h-40 rounded-[5px] border-[5px] border-white shadow-[0_8px_16px_rgba(8,40,38,.24)] sm:h-48";

/** The sheet before there is anything to print on it. */
export function BlankSheet({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn("grid place-items-center", SHEET, className)} style={paperStyle("grey")}>
      {children}
    </div>
  );
}
