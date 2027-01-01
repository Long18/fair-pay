"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type AuthPageLayoutProps = {
  children: ReactNode;
  className?: string;
};

/** Centered single-column shell for standalone auth screens (login, register, reset). */
export function AuthPageLayout({ children, className }: AuthPageLayoutProps) {
  return (
    <div
      className={cn(
        "relative isolate flex min-h-svh items-center justify-center overflow-hidden bg-background p-4",
        className,
      )}
    >
      <div aria-hidden className="brand-crowd absolute inset-0 -z-10 hidden bg-cover bg-center dark:brightness-[.72] md:block" />
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}

AuthPageLayout.displayName = "AuthPageLayout";
