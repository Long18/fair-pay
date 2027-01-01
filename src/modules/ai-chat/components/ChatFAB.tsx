import { memo, useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useHaptics } from "@/hooks/use-haptics";
import { BubbleFace, RAIL, RailBubble, setRailOpen } from "@/components/ui/floating-rail";
import { useAiChatContext } from "../AiChatContext";
import { useAiChatDisplayLanguage } from "../hooks/use-ai-chat-display-language";
import { useAssistantMood } from "../hooks/use-assistant-mood";

/** Opens the FairPay Assistant. Expects AiChatProvider above. */
export const ChatFAB = memo(function ChatFAB() {
  const { tap } = useHaptics();
  const { isChatOpen, openChat, hasUnread } = useAiChatContext();
  const displayLanguage = useAiChatDisplayLanguage();
  const { t } = useTranslation(undefined, { lng: displayLanguage });
  const { mood, status } = useAssistantMood();

  useEffect(() => setRailOpen(RAIL.chat.id, isChatOpen), [isChatOpen]);
  useEffect(() => () => setRailOpen(RAIL.chat.id, false), []);

  const handleOpen = useCallback(() => {
    tap();
    openChat();
  }, [openChat, tap]);

  return (
    <RailBubble
      {...RAIL.chat}
      label={hasUnread ? t("aiChat.openAssistantUnread") : mood === "open" ? t("aiChat.openAssistant") : `${t("aiChat.openAssistant")}. ${status}`}
      hasPanel
      onPress={handleOpen}
      badge={
        hasUnread ? (
          <span aria-hidden className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full border-2 border-background bg-destructive text-[11px] font-bold leading-none text-white">
            1
          </span>
        ) : null
      }
    >
      <BubbleFace who="chat" mood={hasUnread ? "happy" : mood} />
    </RailBubble>
  );
});
