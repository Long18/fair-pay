import { useEffect, useState } from "react";
import { gooeyToast as toast } from "goey-toast";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CopyIcon, ExternalLinkIcon } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { getAdminLocale, useAdminTranslation } from "../../i18n";
import {
  buildSlackBuilderUrl,
  buildSlackMessage,
  createSlackReminder,
  readSlackText,
  rememberSlackText,
  reminderPicturePath,
  updateSlackReminder,
  type SlackReminder,
} from "./slack-reminder";

function ReminderPicture({ src, alt, errorText }: { src: string; alt: string; errorText: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <div className={cn("relative overflow-hidden rounded-md border", state === "loading" && "min-h-40")}>
      {state === "loading" ? <Skeleton className="absolute inset-0 rounded-none" /> : null}
      {state === "failed" ? (
        <p className="p-4 text-sm text-muted-foreground">{errorText}</p>
      ) : (
        <img
          src={src}
          alt={alt}
          className={cn("block h-auto w-full", state === "loading" && "opacity-0")}
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
        />
      )}
    </div>
  );
}

function SlackReminderBody({ userIds, scope, onClose }: { userIds: string[]; scope: string; onClose: () => void }) {
  const { tAdmin, i18n } = useAdminTranslation();
  const language = i18n.resolvedLanguage || i18n.language || "vi";
  const [reminder, setReminder] = useState<SlackReminder | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState(() => readSlackText() || tAdmin("devtool.slack.messageText"));

  // The list is frozen when the dialog opens, so it is asked for once.
  useEffect(() => {
    let active = true;
    createSlackReminder(userIds, scope).then(
      (result) => active && setReminder(result),
      (error) => {
        console.error("[slack-reminder] could not prepare", error);
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const token = reminder?.token;
  const message = token ? buildSlackMessage(token, language, tAdmin, text) : null;

  const markOpened = () => {
    rememberSlackText(text === tAdmin("devtool.slack.messageText") ? "" : text);
    if (token) updateSlackReminder(token, "opened").catch((error) => console.error("[slack-reminder] not recorded", error));
  };

  const closeLast = async () => {
    if (!reminder?.last) return;
    try {
      await updateSlackReminder(reminder.last.token, "closed");
      setReminder({ ...reminder, last: null });
      toast.success(tAdmin("devtool.slack.closed"));
    } catch {
      toast.error(tAdmin("devtool.slack.closeFailed"));
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(message, null, 2));
      markOpened();
      toast.success(tAdmin("devtool.slack.copied"));
    } catch {
      toast.error(tAdmin("devtool.slack.copyFailed"));
    }
  };

  if (failed || reminder?.people === 0) {
    return (
      <p role="alert" className="py-6 text-sm text-muted-foreground">
        {tAdmin(failed ? "devtool.slack.prepareFailed" : "devtool.slack.nobody")}
      </p>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <div className="space-y-2 rounded-lg border p-3">
          <Label htmlFor="slack-message">{tAdmin("devtool.slack.messageLabel")}</Label>
          <Textarea
            id="slack-message"
            rows={3}
            maxLength={1000}
            value={text}
            placeholder={tAdmin("devtool.slack.messageText")}
            aria-describedby="slack-message-hint"
            onChange={(event) => setText(event.target.value)}
          />
          <p id="slack-message-hint" className="text-xs text-muted-foreground">{tAdmin("devtool.slack.messageHint")}</p>
          {token ? (
            <ReminderPicture
              src={reminderPicturePath(token, language)}
              alt={tAdmin("devtool.slack.messageAlt")}
              errorText={tAdmin("devtool.slack.pictureFailed")}
            />
          ) : (
            <Skeleton className="h-56 w-full rounded-md" />
          )}
          <span className={cn(buttonVariants({ size: "sm" }), "pointer-events-none")}>{tAdmin("devtool.slack.messageButton")}</span>
        </div>

        {reminder?.last ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {tAdmin("devtool.slack.lastOpened", {
                time: new Date(reminder.last.opened_at).toLocaleString(getAdminLocale(language), { dateStyle: "short", timeStyle: "short" }),
              })}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={closeLast}>
              {tAdmin("devtool.slack.closeLast")}
            </Button>
          </div>
        ) : null}

        <p className="text-sm text-muted-foreground">{tAdmin("devtool.slack.channelHint")} {tAdmin("devtool.slack.messageNote")}</p>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={copy} disabled={!message}>
          <CopyIcon className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {tAdmin("devtool.slack.copy")}
        </Button>
        {message ? (
          <Button asChild>
            <a
              href={buildSlackBuilderUrl(message)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                markOpened();
                onClose();
              }}
            >
              <ExternalLinkIcon className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tAdmin("devtool.slack.open")}
            </a>
          </Button>
        ) : (
          <Button type="button" disabled>{tAdmin("devtool.slack.open")}</Button>
        )}
      </DialogFooter>
    </>
  );
}

export interface SlackReminderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userIds: string[];
  /** Value of the group filter: "all", "__direct__" or a group id. */
  scope: string;
}

export function SlackReminderDialog({ open, onOpenChange, userIds, scope }: SlackReminderDialogProps) {
  const { tAdmin } = useAdminTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(92dvh,860px)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tAdmin("devtool.slack.title")}</DialogTitle>
          <DialogDescription>{tAdmin("devtool.slack.description")}</DialogDescription>
        </DialogHeader>
        <SlackReminderBody userIds={userIds} scope={scope} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
