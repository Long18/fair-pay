import { BrandScene } from "@/components/brand/brand-scene";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useGo, useResourceParams, useTranslate } from "@refinedev/core";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { ChevronLeftIcon, InfoIcon } from "@/components/ui/icons";
import { useHaptics } from "@/hooks/use-haptics";
/**
 * When the app is navigated to a non-existent route, refine shows a default error page.
 * A custom error component can be used for this error page.
 *
 * @see {@link https://refine.dev/docs/packages/documentation/routers/} for more details.
 */
export function ErrorComponent() {
  const [errorMessage, setErrorMessage] = useState<string>();

  const translate = useTranslate();
  const { t } = useTranslation();
  const go = useGo();
  const { tap } = useHaptics();

  const { resource, action } = useResourceParams();

  useEffect(() => {
    if (resource && action) {
      setErrorMessage(
        translate(
          "pages.error.info",
          {
            action: action,
            resource: resource?.name,
          },
          `You may have forgotten to add the "${action}" component to "${resource?.name}" resource.`
        )
      );
    }
  }, [resource, action, translate]);

  return (
    <div
      className={cn(
        "flex",
        "items-center",
        "justify-center",
        "bg-background",
        "my-auto"
      )}
    >
      <div className={cn("text-center", "space-y-8")}>
        <div className={cn("flex", "justify-center")}>
          <BrandScene name="lost" size="lg" />
        </div>

        <div className={cn("space-y-4")}>
          <h1 className={cn("text-2xl", "font-semibold", "text-foreground")}>
            {t("pages.error.title", "Page not found.")}
          </h1>

          <div
            className={cn("flex", "items-center", "justify-center", "gap-2")}
          >
            <p className={cn("text-muted-foreground")}>
              {t("pages.error.description",
                "The page you're looking for does not exist."
              )}
            </p>
            {errorMessage && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto w-auto p-0 hover:bg-transparent"
                      data-testid="error-component-tooltip"
                    >
                      <InfoIcon
                        className={cn(
                          "h-4",
                          "w-4",
                          "text-muted-foreground",
                          "cursor-help"
                        )}
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{errorMessage}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        </div>

        <Button
          onClick={() => {
            tap();
            go({ to: "/" });
          }}
          className={cn("flex", "items-center", "gap-2", "mx-auto")}
        >
          <ChevronLeftIcon className={cn("h-4", "w-4")} />
          {t("pages.error.backHome", "Back to homepage")}
        </Button>
      </div>
    </div>
  );
}

ErrorComponent.displayName = "ErrorComponent";
