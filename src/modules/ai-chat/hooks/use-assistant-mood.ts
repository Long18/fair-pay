import { useTranslation } from "react-i18next";
import type { Mood } from "@/components/ui/floating-rail";
import { useAiChatContext } from "../AiChatContext";
import { useAiChatDisplayLanguage } from "./use-ai-chat-display-language";

/** What the assistant is doing, as a face and as words. */
export function useAssistantMood(): { mood: Mood; status: string } {
  const { localLlmStatus, isLoading, fabDone } = useAiChatContext();
  const lng = useAiChatDisplayLanguage();
  const { t } = useTranslation(undefined, { lng });

  if (localLlmStatus.state === "unsupported") return { mood: "worry", status: t("aiChat.status.unavailable") };
  if (localLlmStatus.state === "error") return { mood: "worry", status: t("aiChat.status.loadFailed") };
  if (localLlmStatus.state === "loading") {
    const pct = Math.round(Math.min(1, Math.max(0, localLlmStatus.progress)) * 100);
    return { mood: "sleep", status: t(localLlmStatus.fromCache ? "aiChat.status.loadingFromDevice" : "aiChat.status.loading", { pct }) };
  }
  if (isLoading) return { mood: "think", status: t("aiChat.status.answering") };
  return { mood: fabDone ? "happy" : "open", status: t("aiChat.status.onDevice") };
}
