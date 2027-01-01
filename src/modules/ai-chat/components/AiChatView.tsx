import { memo, useCallback, useMemo, useState } from "react";
import { isWeakExpenseChatModel } from "@/lib/local-llm/types";
import { useTranslation } from "react-i18next";
import { useGetIdentity } from "@refinedev/core";
import { loadModel } from "@/lib/local-llm/client";
import type { WebLlmModelId } from "@/lib/local-llm/types";
import { Button } from "@/components/ui/button";
import {
  MenuIcon,
  MessageSquareIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from "@/components/ui/icons";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { BubbleFace } from "@/components/ui/floating-rail";
import { Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHaptics } from "@/hooks/use-haptics";
import type { Profile } from "@/modules/profile/types";
import { useAiChatContext } from "../AiChatContext";
import { useAiChatDisplayLanguage } from "../hooks/use-ai-chat-display-language";
import { useAssistantMood } from "../hooks/use-assistant-mood";
import { ChatEmptyState } from "./ChatEmptyState";
import { ChatInput } from "./ChatInput";
import { ChatInsightsPanel } from "./ChatInsightsPanel";
import { ChatSidebar } from "./ChatSidebar";
import { ChatThread } from "./ChatThread";
import { ModelSelectDialog } from "./ModelSelectDialog";

type ActiveTab = "chat" | "insights";

function firstNameFrom(fullName?: string | null): string | undefined {
  if (!fullName?.trim()) return undefined;
  return fullName.trim().split(/\s+/)[0];
}

interface AiChatViewProps {
  /** Narrow panel or phone sheet: one column, whatever the screen width. */
  compact?: boolean;
  onExpand?: () => void;
  onShrink?: () => void;
  onClose: () => void;
}

/** Chat UI body (sidebar + thread) sized to fill a dialog or other fixed-height shell. */
export const AiChatView = memo(function AiChatView({ compact = false, onExpand, onShrink, onClose }: AiChatViewProps) {
  const displayLanguage = useAiChatDisplayLanguage();
  const { t } = useTranslation(undefined, { lng: displayLanguage });
  const { data: identity } = useGetIdentity<Profile>();
  const { tap } = useHaptics();
  const { mood, status } = useAssistantMood();
  const {
    messages,
    isLoading,
    conversationId,
    conversations,
    pendingPreview,
    localLlmStatus,
    selectedModel,
    selectLocalModel,
    sendMessage,
    attachReceiptImage,
    clearChat,
    newChat,
    selectConversation,
    deleteConversation,
  } = useAiChatContext();

  const [modelDialogOpen, setModelDialogOpen] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");

  const inputDisabled =
    isLoading || Boolean(pendingPreview) || localLlmStatus.state === "unsupported";

  const isEmpty = messages.length === 0 && !pendingPreview;

  const showWeakModelWarning = useMemo(
    () => isWeakExpenseChatModel(selectedModel),
    [selectedModel],
  );

  const pills = useMemo(
    () => [
      { key: "balances", label: t("aiChat.pills.balances"), prompt: t("aiChat.suggestions.whoOwes") },
      { key: "groups", label: t("aiChat.pills.groups"), prompt: t("aiChat.suggestions.myGroups") },
      { key: "friends", label: t("aiChat.pills.friends"), prompt: t("aiChat.suggestions.myFriends") },
      { key: "spending", label: t("aiChat.pills.spending"), prompt: t("aiChat.suggestions.topSpending") },
      {
        key: "expense",
        label: t("aiChat.pills.expense"),
        prompt: t("aiChat.suggestions.dinnerExpense"),
      },
    ],
    [t],
  );

  const handleSelectAndLoad = useCallback(
    async (model: WebLlmModelId) => {
      tap();
      selectLocalModel(model);
      await loadModel(model);
    },
    [selectLocalModel, tap],
  );

  const handleSuggestion = useCallback(
    (prompt: string) => {
      tap();
      setActiveTab("chat");
      setMobileHistoryOpen(false);
      void sendMessage(prompt);
    },
    [sendMessage, tap],
  );

  const handleSelectConversation = useCallback(
    (id: string) => {
      selectConversation(id);
      setActiveTab("chat");
      setMobileHistoryOpen(false);
    },
    [selectConversation],
  );

  const handleNewChat = useCallback(() => {
    tap();
    newChat();
    setActiveTab("chat");
    setMobileHistoryOpen(false);
  }, [newChat, tap]);

  const sidebarProps = {
    conversations,
    activeId: conversationId,
    onSelect: handleSelectConversation,
    onDelete: deleteConversation,
    onNewChat: handleNewChat,
    language: displayLanguage,
  };

  const historyButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-11 shrink-0 rounded-xl text-muted-foreground"
      onClick={() => {
        tap();
        setMobileHistoryOpen(true);
      }}
      aria-label={t("aiChat.chatHistory")}
    >
      <MenuIcon size={17} />
    </Button>
  );
  const resize = onExpand ?? onShrink;
  const windowButtons = (
    <div className="flex shrink-0 items-center">
      {resize ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 rounded-xl text-muted-foreground"
          onClick={() => {
            tap();
            resize();
          }}
          aria-label={onExpand ? t("aiChat.expandWindow") : t("aiChat.shrinkWindow")}
        >
          {onExpand ? <Maximize2 className="size-[17px]" /> : <Minimize2 className="size-[17px]" />}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="relative z-20 size-11 rounded-xl text-muted-foreground"
        onClick={onClose}
        aria-label={t("aiChat.closeAssistant")}
      >
        <XIcon className="size-5" />
      </Button>
    </div>
  );

  return (
    <div className="@container/chat flex h-full min-h-0 flex-col bg-background">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop sidebar */}
        <div className={cn("hidden h-full w-[260px] shrink-0 xl:w-[280px]", !compact && "lg:block")}>
          <ChatSidebar {...sidebarProps} />
        </div>

        {/* Main pane */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className={cn("shrink-0 border-b border-border/60", compact ? "px-2 pb-1.5 pt-2" : "flex items-center justify-between gap-2 px-4 py-2")}>
            <div className={cn("flex min-w-0 items-center gap-2.5", compact && "pl-[6.25rem]")}>
              {compact ? null : (
                <>
                  <span className="lg:hidden">{historyButton}</span>
                  <span className="size-11 shrink-0"><BubbleFace who="chat" mood={mood} /></span>
                </>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold leading-tight">{t("aiChat.title")}</p>
                <p className="truncate text-[13px] leading-tight text-muted-foreground" aria-live="polite">{status}</p>
              </div>
              {compact ? windowButtons : null}
            </div>

            <div className={cn("flex shrink-0 items-center gap-1", compact && "mt-2 justify-between")}>
              {compact ? historyButton : null}
              <div className="inline-flex rounded-xl border border-border/60 bg-muted/40 p-0.5">
                {(["chat", "insights"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      tap();
                      setActiveTab(tab);
                    }}
                    className={cn(
                      "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-10",
                      activeTab === tab
                        ? "bg-card text-foreground shadow-none"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    aria-current={activeTab === tab ? "page" : undefined}
                  >
                    {tab === "chat" ? <MessageSquareIcon size={13} /> : <SparklesIcon size={13} />}
                    {tab === "chat" ? t("aiChat.tabs.chat") : t("aiChat.tabs.insights")}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  tap();
                  clearChat();
                }}
                disabled={messages.length === 0 && !pendingPreview}
                aria-label={t("aiChat.clearChat")}
                className="size-11 rounded-xl text-muted-foreground hover:text-destructive"
              >
                <Trash2Icon size={16} />
              </Button>
              {compact ? null : windowButtons}
            </div>
          </header>

          {activeTab === "chat" ? (
            <>
              <ChatThread
                emptyState={
                  <ChatEmptyState
                    firstName={firstNameFrom(identity?.full_name)}
                    language={displayLanguage}
                  />
                }
              />

              <div className="shrink-0 border-t border-border/60 bg-background px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4">
                <div className="mx-auto w-full max-w-3xl min-w-0 space-y-3">
                  {isEmpty && (
                    <div
                      className="flex min-w-0 flex-wrap gap-2 animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
                      role="group"
                      aria-label={t("aiChat.quickActionsLabel")}
                    >
                      {pills.map((pill) => (
                        <button
                          key={pill.key}
                          type="button"
                          onClick={() => handleSuggestion(pill.prompt)}
                          disabled={inputDisabled}
                          className={cn(
                            "min-h-11 min-w-0 cursor-pointer rounded-full border border-border/60 bg-card px-4 text-left text-[13px] font-medium text-foreground shadow-none",
                            "transition-colors hover:border-primary/30 hover:bg-muted/40",
                            "disabled:pointer-events-none disabled:opacity-40",
                            pill.key === "balances" || pill.key === "expense"
                              ? "font-semibold"
                              : "",
                          )}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {showWeakModelWarning && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
                      <p className="font-medium">{t("aiChat.weakModelWarning.title")}</p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        {t("aiChat.weakModelWarning.body")}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2 h-7 text-xs"
                        onClick={() => {
                          tap();
                          setModelDialogOpen(true);
                        }}
                      >
                        {t("aiChat.weakModelWarning.action")}
                      </Button>
                    </div>
                  )}
                  <ChatInput
                    onSend={sendMessage}
                    onAttachImage={attachReceiptImage}
                    isLoading={isLoading}
                    disabled={inputDisabled}
                    selectedModel={selectedModel}
                    localLlmStatus={localLlmStatus}
                    onOpenModelDialog={() => {
                      tap();
                      setModelDialogOpen(true);
                    }}
                  />
                  {pendingPreview && (
                    <p className="text-center text-xs text-muted-foreground">
                      {t("aiChat.pendingPreview")}
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-hidden">
              <ChatInsightsPanel
                onAskPrompt={(prompt) => {
                  setActiveTab("chat");
                  setTimeout(() => handleSuggestion(prompt), 120);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile history drawer */}
      <Sheet open={mobileHistoryOpen} onOpenChange={setMobileHistoryOpen}>
        <SheetContent side="left" className="w-[min(100%,320px)] p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>{t("aiChat.chatHistory")}</SheetTitle>
          </SheetHeader>
          <ChatSidebar {...sidebarProps} />
        </SheetContent>
      </Sheet>

      <ModelSelectDialog
        open={modelDialogOpen}
        onOpenChange={setModelDialogOpen}
        selectedModel={selectedModel}
        localLlmStatus={localLlmStatus}
        onSelectAndLoad={handleSelectAndLoad}
      />
    </div>
  );
});
