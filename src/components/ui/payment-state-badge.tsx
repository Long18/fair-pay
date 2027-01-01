import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { StateGlyph } from "@/components/brand/state-glyph";
import { cn } from "@/lib/utils";

const paymentStateBadgeVariants = cva(
  "inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 gap-1 transition-colors",
  {
    variants: {
      state: {
        paid: "border-status-success-border bg-status-success-bg text-status-success-foreground",
        unpaid: "border-status-warning-border bg-status-warning-bg text-status-warning-foreground",
        partial: "border-status-info-border bg-status-info-bg text-status-info-foreground",
      },
      size: {
        sm: "text-xs px-1.5 py-0.5 [&>svg]:size-2.5",
        md: "text-xs px-2 py-0.5 [&>svg]:size-3",
        lg: "text-sm px-2.5 py-1 [&>svg]:size-3.5",
      },
    },
    defaultVariants: {
      state: "unpaid",
      size: "md",
    },
  }
);

export interface PaymentStateBadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof paymentStateBadgeVariants> {
  state: "paid" | "unpaid" | "partial";
  percentage?: number;
}

const PaymentStateBadge = React.forwardRef<HTMLSpanElement, PaymentStateBadgeProps>(
  ({ className, state, size, percentage, ...props }, ref) => {
    const { t } = useTranslation();
    // Pop once when a mounted badge changes state, never on first render.
    const [shownState, setShownState] = React.useState(state);
    const [changed, setChanged] = React.useState(false);
    if (state !== shownState) {
      setShownState(state);
      setChanged(true);
    }

    const getIcon = () => {
      switch (state) {
        case "paid":
          return <StateGlyph state="paid" />;
        case "unpaid":
          return <StateGlyph state="unpaid" />;
        case "partial":
          return <StateGlyph state="partial" />;
        default: {
          const _exhaustive: never = state;
          return _exhaustive;
        }
      }
    };

    const getLabel = () => {
      switch (state) {
        case "paid":
          return t("status.paid");
        case "unpaid":
          return t("status.unpaid");
        case "partial":
          return percentage !== undefined
            ? t("status.partialPercentPaid", { percentage })
            : t("status.partial");
        default: {
          const _exhaustive: never = state;
          return _exhaustive;
        }
      }
    };

    return (
      <span
        key={state}
        ref={ref}
        className={cn(
          paymentStateBadgeVariants({ state, size }),
          changed &&
            "animate-in fade-in-0 zoom-in-90 duration-(--animation-duration-normal) ease-out",
          className
        )}
        // Without this the pop replays when the row is moved or shown again
        onAnimationEnd={() => setChanged(false)}
        {...props}
      >
        {getIcon()}
        <span>{getLabel()}</span>
      </span>
    );
  }
);

PaymentStateBadge.displayName = "PaymentStateBadge";

export { PaymentStateBadge, paymentStateBadgeVariants };
