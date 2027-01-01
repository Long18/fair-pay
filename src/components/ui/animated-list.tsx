import * as React from "react";
import { motion } from "framer-motion";

import { useReducedMotion } from "@/hooks/ui/use-reduced-motion";
import { DURATION_S, EASING } from "@/lib/motion";

type HTMLTag = keyof React.JSX.IntrinsicElements extends infer K
  ? K extends keyof HTMLElementTagNameMap
    ? K
    : never
  : never;

interface AnimatedListProps {
  items: unknown[];
  as?: HTMLTag;
  className?: string;
  children: React.ReactNode;
}

function AnimatedList({
  items: _items,
  as: Tag = "div",
  className,
  children,
}: AnimatedListProps) {
  const reducedMotion = useReducedMotion();
  const childArray = React.Children.toArray(children);

  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag className={className} {...({} as any)}>
      {childArray.map((child, index) => {
        const key =
          React.isValidElement(child) && child.key != null
            ? child.key
            : index;
        return (
          <motion.div
            key={key}
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: DURATION_S.fast, ease: EASING.out }}
          >
            {child}
          </motion.div>
        );
      })}
    </Tag>
  );
}

export { AnimatedList };
