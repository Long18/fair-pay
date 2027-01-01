import { cn } from "@/lib/utils";

/** The smiling receipt from the app icon, one picture per situation. Files: public/assets/brand. */
export type BrandSceneName =
  | "smile" | "paid" | "friends" | "search" | "sleep" | "lost" | "oops" | "mail"
  | "lock" | "repeat" | "expense" | "money" | "calc" | "chat";

const SIZES = { sm: 72, md: 112, lg: 160 } as const;

interface BrandSceneProps {
  name: BrandSceneName;
  size?: keyof typeof SIZES;
  className?: string;
}

/** Decorative: the words next to it carry the meaning. Width and height are fixed, so nothing moves when it loads. */
export function BrandScene({ name, size = "md", className }: BrandSceneProps) {
  const px = SIZES[size];
  return (
    <img
      src={`/assets/brand/${name}.webp`}
      alt=""
      aria-hidden
      width={px}
      height={px}
      decoding="async"
      draggable={false}
      data-slot="brand-scene"
      className={cn("shrink-0 select-none", className)}
      style={{ width: px, height: px }}
    />
  );
}
