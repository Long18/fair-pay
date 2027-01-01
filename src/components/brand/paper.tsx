import { type ComponentProps } from "react";
import { BubbleFace, type Mood } from "@/components/ui/floating-rail/bubble-face";
import { cn } from "@/lib/utils";

/** A receipt: round at the top, torn at the bottom. Put `Perforation` between its parts. */
export function Paper({ className, torn = true, ...props }: ComponentProps<"div"> & { torn?: boolean }) {
  return <div data-slot="paper" className={cn("brand-paper", torn ? "brand-teeth" : "mb-0 rounded-b-[1.25rem]", className)} {...props} />;
}

export function Perforation({ className }: { className?: string }) {
  return <div aria-hidden className={cn("brand-perforation", className)} />;
}

/** The receipt holding the top edge of a sheet. Lives inside a `Paper` with room above it. `away`: it ducked behind the sheet. */
export function PeekingReceipt({ mood = "open", away = false, className }: { mood?: Mood; away?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute bottom-full right-4 block w-[8.5rem] select-none md:right-10 md:w-[12rem]", className)}>
      <span className="relative block aspect-[360/236] overflow-hidden">
        <span className={cn("block size-full transition-transform duration-300 ease-in-out motion-reduce:transition-none", away && "translate-y-full")}>
          <BubbleFace who="peek" mood={mood} />
        </span>
      </span>
      <img src="/assets/brand/bubble/hands.webp" alt="" draggable={false} className={cn("absolute left-0 top-[calc(100%-0.6rem)] w-full transition-opacity duration-200 motion-reduce:transition-none md:top-[calc(100%-1rem)]", away && "opacity-0")} />
    </span>
  );
}

/** The same receipt looking over a line inside a dialog, where nothing may stick out. Sits in a `relative` header. */
export function HeaderPeek({ mood = "open" }: { mood?: Mood }) {
  return (
    <span aria-hidden className="pointer-events-none absolute -bottom-px right-14 block h-11 w-[4.25rem] select-none overflow-hidden md:right-12">
      <span className="absolute inset-x-0 top-0 block aspect-[360/236]">
        <BubbleFace who="peek" mood={mood} />
      </span>
    </span>
  );
}

/** Crooked on purpose, like a real stamp. `fresh` presses it down. */
export function PaidStamp({ label, fresh, className }: { label: string; fresh?: boolean; className?: string }) {
  return (
    <span className={cn("brand-stamp text-[13px]", fresh && "brand-stamp-in", className)}>
      <img src="/assets/brand/bubble/paid-mini.webp" alt="" width={24} height={24} className="size-6" />
      {label}
    </span>
  );
}
