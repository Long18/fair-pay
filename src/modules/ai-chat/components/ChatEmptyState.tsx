import { BrandScene } from "@/components/brand/brand-scene";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { ResponseLanguageCode } from "../utils/detect-user-message-language";

interface ChatEmptyStateProps {
  firstName?: string;
  className?: string;
  language?: ResponseLanguageCode;
}

export const ChatEmptyState = memo(function ChatEmptyState({
  firstName,
  className,
  language,
}: ChatEmptyStateProps) {
  const { t } = useTranslation(undefined, { lng: language });
  const hour = new Date().getHours();
  const greetingKey =
    hour < 12
      ? "aiChat.greeting.morning"
      : hour < 18
        ? "aiChat.greeting.afternoon"
        : "aiChat.greeting.evening";
  const name = firstName?.trim() || t("aiChat.greeting.fallbackName");

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-2 py-6 sm:px-4 sm:py-8 text-center animate-in fade-in-0 duration-500",
        className,
      )}
    >
      <BrandScene name="chat" />

      <div className="max-w-sm space-y-2">
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {t(greetingKey, { name })}
        </h1>
        <p className="text-sm leading-snug text-muted-foreground">{t("aiChat.welcome")}</p>
        <p className="text-xs text-muted-foreground/80">{t("aiChat.empty.hint")}</p>
      </div>
    </div>
  );
});
