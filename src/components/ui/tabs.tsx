"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";
import * as React from "react";

import { DURATION_S, PILL_TRANSITION, useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

const tabsListVariants = cva(
  "text-muted-foreground inline-flex w-fit items-center justify-center",
  {
    variants: {
      variant: {
        pill: "bg-muted relative h-9 rounded-lg p-[3px]",
        underline:
          "bg-transparent h-auto gap-1 rounded-none border-b border-border p-0",
      },
    },
    defaultVariants: {
      variant: "pill",
    },
  }
);

const tabsTriggerVariants = cva(
  "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-[color,box-shadow] focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        pill: "dark:data-[state=active]:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring text-foreground dark:text-muted-foreground relative isolate h-[calc(100%-1px)] rounded-md border border-transparent px-2 py-1",
        underline:
          "text-muted-foreground data-[state=active]:text-foreground focus-visible:ring-ring/50 rounded-none border-b-2 border-transparent px-3 py-2 shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none",
      },
    },
    defaultVariants: {
      variant: "pill",
    },
  }
);

type TabsVariant = NonNullable<VariantProps<typeof tabsListVariants>["variant"]>;

const TabsContext = React.createContext<{
  variant: TabsVariant;
  quick: boolean;
  current?: string;
  pillId: string;
}>({ variant: "pill", quick: false, pillId: "" });

function Tabs({
  className,
  variant = "pill",
  quick = false,
  value,
  defaultValue,
  onValueChange,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> &
  VariantProps<typeof tabsListVariants> & {
    /** Admin speed: shorter pill and content motion. */
    quick?: boolean;
  }) {
  const pillId = React.useId();
  // Radix keeps an uncontrolled value to itself; the sliding pill needs it too.
  const [ownValue, setOwnValue] = React.useState(defaultValue);
  const current = value ?? ownValue;
  const context = React.useMemo(
    () => ({ variant: variant ?? "pill", quick, current, pillId }),
    [variant, quick, current, pillId]
  );

  return (
    <TabsContext.Provider value={context}>
      <TabsPrimitive.Root
        data-slot="tabs"
        data-variant={variant}
        className={cn("flex flex-col gap-2", className)}
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => {
          setOwnValue(next);
          onValueChange?.(next);
        }}
        {...props}
      />
    </TabsContext.Provider>
  );
}

function TabsList({
  className,
  variant: variantProp,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  const { variant: contextVariant } = React.useContext(TabsContext);
  const variant = variantProp ?? contextVariant;

  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  value,
  variant: variantProp,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> &
  VariantProps<typeof tabsTriggerVariants>) {
  const { variant: contextVariant, quick, current, pillId } = React.useContext(TabsContext);
  const variant = variantProp ?? contextVariant;
  const reducedMotion = useReducedMotion();

  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      data-variant={variant}
      value={value}
      className={cn(tabsTriggerVariants({ variant }), className)}
      {...props}
    >
      {variant === "pill" && current === value ? (
        <motion.span
          aria-hidden
          layoutId={reducedMotion ? undefined : pillId}
          layoutDependency={current}
          transition={
            quick ? { ...PILL_TRANSITION, duration: DURATION_S.fast } : PILL_TRANSITION
          }
          className="absolute -inset-px -z-10 rounded-[inherit] border border-transparent bg-background shadow-sm dark:border-input dark:bg-input/30"
        />
      ) : null}
      {children}
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({
  className,
  children,
  value,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const { quick } = React.useContext(TabsContext);

  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        "flex-1 outline-none ease-out data-[state=active]:animate-in data-[state=active]:fade-in-0",
        quick ? "duration-(--animation-duration-micro)" : "duration-(--animation-duration-normal)",
        className
      )}
      value={value}
      {...props}
    >
      {children}
    </TabsPrimitive.Content>
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
