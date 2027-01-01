import { memo, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { BubbleFace, RAIL, RailPanel } from "@/components/ui/floating-rail";
import { useMediaQuery } from "@/hooks/ui/use-media-query";
import { useAiChatContext } from "../AiChatContext";
import { useAiChatDisplayLanguage } from "../hooks/use-ai-chat-display-language";
import { useAssistantMood } from "../hooks/use-assistant-mood";
import { AiChatView } from "./AiChatView";

/**
 * The assistant. Desktop: a panel docked beside the page, which stays usable, with a button for the
 * large window. Phone: a sheet.
 */
export const AiChatDialog = memo(function AiChatDialog() {
  const displayLanguage = useAiChatDisplayLanguage();
  const { t } = useTranslation(undefined, { lng: displayLanguage });
  const { isChatOpen, setChatOpen } = useAiChatContext();
  const { mood } = useAssistantMood();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [wantsLarge, setLarge] = useState(false);
  const large = wantsLarge && isDesktop;
  const { pathname } = useLocation();

  // A sheet or the large window would hide the page that was just opened from a link in the chat
  const shownOn = useRef(pathname);
  useEffect(() => {
    // Loaded on first open, so the first run is the opening itself, not a change of page
    if (shownOn.current === pathname) return;
    shownOn.current = pathname;
    if (!window.matchMedia("(min-width: 768px)").matches) setChatOpen(false);
    setLarge(false);
  }, [pathname, setChatOpen]);

  return (
    <>
      <Dialog open={isChatOpen && large} onOpenChange={setChatOpen}>
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            document.querySelector<HTMLElement>(`[data-rail-bubble="${RAIL.chat.id}"]`)?.focus({ preventScroll: true });
          }}
          className="flex h-[min(85dvh,900px)] max-h-[90vh] w-full max-w-[min(1100px,calc(100%-2rem))] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-[min(1100px,calc(100%-2rem))]"
        >
          <DialogTitle className="sr-only">{t("aiChat.title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("aiChat.subtitle")}</DialogDescription>
          <div className="min-h-0 flex-1">
            <AiChatView onShrink={() => setLarge(false)} onClose={() => setChatOpen(false)} />
          </div>
        </DialogContent>
      </Dialog>

      <RailPanel
        id={RAIL.chat.id}
        open={isChatOpen && !large}
        onOpenChange={setChatOpen}
        title={t("aiChat.title")}
        description={t("aiChat.subtitle")}
        modal={false}
        className="bg-background max-md:h-[88dvh] md:bottom-6 md:h-[min(41rem,calc(100dvh-8.5rem))] md:w-[25.5rem]"
        mascot={
          <span className="pointer-events-none absolute -top-10 left-3 z-20 size-[5.5rem]">
            <BubbleFace who="chat" mood={mood} />
          </span>
        }
      >
        <div className="min-h-0 flex-1 overflow-hidden rounded-[inherit]">
          <AiChatView compact onExpand={isDesktop ? () => setLarge(true) : undefined} onClose={() => setChatOpen(false)} />
        </div>
      </RailPanel>
    </>
  );
});
