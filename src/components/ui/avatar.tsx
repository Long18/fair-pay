"use client";

import * as AvatarPrimitive from "@radix-ui/react-avatar";
import * as React from "react";

import { INKS, LIT, inkFor } from "@/components/brand/tear";
import { cn } from "@/lib/utils";

/** Whose avatar this is, read from the photo's alt text so callers need not change. */
const Owner = React.createContext<string | null>(null);
const ownerOf = (children: React.ReactNode) => {
  for (const child of React.Children.toArray(children)) {
    if (React.isValidElement<{ alt?: string }>(child) && child.props.alt) return child.props.alt;
  }
  return null;
};

function Avatar({
  className,
  owner,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Root> & { owner?: string | null }) {
  return (
    <Owner.Provider value={owner ?? ownerOf(props.children)}>
      <AvatarPrimitive.Root
        data-slot="avatar"
        className={cn(
          "relative flex size-8 shrink-0 overflow-hidden rounded-full",
          className
        )}
        {...props}
      />
    </Owner.Provider>
  );
}

function AvatarImage({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn("aspect-square size-full", className)}
      {...props}
    />
  );
}

function AvatarFallback({
  className,
  children,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Fallback>) {
  const owner = React.useContext(Owner);
  const ink = owner ? inkFor(owner) : null;
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "bg-muted text-foreground flex size-full items-center justify-center rounded-full font-medium",
        className,
        ink && "brand-person font-semibold"
      )}
      style={ink ? ({ "--ink": INKS[ink][0], "--ink-lit": LIT[ink] } as React.CSSProperties) : undefined}
      {...props}
    >
      {children}
    </AvatarPrimitive.Fallback>
  );
}

export { Avatar, AvatarFallback, AvatarImage };
