import { useEffect, useState } from "react";
import { gooeyToast as toast } from "goey-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CopyIcon, ExternalLinkIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getAdminLocale, useAdminTranslation } from "../../i18n";
import {
  buildSlackBuilderUrl,
  buildSlackMessage,
  createSlackReminder,
  parseWorkspaceId,
  readWorkspaces,
  rememberWorkspace,
  reminderPicturePath,
  updateSlackReminder,
  type SlackReminder,
} from "./slack-reminder";

const NEW_WORKSPACE = "__new__";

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
  const [workspaces, setWorkspaces] = useState(readWorkspaces);
  const [workspaceId, setWorkspaceId] = useState(() => workspaces[0].id);
  const [address, setAddress] = useState("");
  const [name, setName] = useState("");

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

  const adding = workspaceId === NEW_WORKSPACE;
  const newId = parseWorkspaceId(address.trim());
  const target = adding
    ? newId && { id: newId, name: name.trim() || newId }
    : workspaces.find((item) => item.id === workspaceId);
  const token = reminder?.token;
  const message = token ? buildSlackMessage(token, language, tAdmin) : null;

  const markOpened = () => {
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
          <p className="font-semibold">{tAdmin("devtool.slack.messageTitle")}</p>
          <p className="text-sm">{tAdmin("devtool.slack.messageBody")}</p>
          <p className="text-sm text-primary">{tAdmin("devtool.slack.messageLink")}</p>
          {token ? (
            <ReminderPicture
              src={reminderPicturePath(token, language)}
              alt={tAdmin("devtool.slack.messageAlt")}
              errorText={tAdmin("devtool.slack.pictureFailed")}
            />
          ) : (
            <Skeleton className="h-56 w-full rounded-md" />
          )}
          <p className="text-xs text-muted-foreground">{tAdmin("devtool.slack.messageNote")}</p>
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

        <div className="space-y-2">
          <Label htmlFor="slack-workspace">{tAdmin("devtool.slack.workspace")}</Label>
          <Select value={workspaceId} onValueChange={setWorkspaceId}>
            <SelectTrigger id="slack-workspace" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {workspaces.map((item) => (
                <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
              ))}
              <SelectItem value={NEW_WORKSPACE}>{tAdmin("devtool.slack.addWorkspace")}</SelectItem>
            </SelectContent>
          </Select>
          {adding ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="https://app.slack.com/client/T…"
                aria-label={tAdmin("devtool.slack.workspaceAddress")}
                aria-invalid={address !== "" && !newId}
              />
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={tAdmin("devtool.slack.workspaceName")}
                aria-label={tAdmin("devtool.slack.workspaceName")}
              />
              <p className="text-xs text-muted-foreground sm:col-span-2">{tAdmin("devtool.slack.workspaceHint")}</p>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">{tAdmin("devtool.slack.channelHint")}</p>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={copy} disabled={!message}>
          <CopyIcon className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {tAdmin("devtool.slack.copy")}
        </Button>
        {message && target ? (
          <Button asChild>
            <a
              href={buildSlackBuilderUrl(target.id, message)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                markOpened();
                setWorkspaces(rememberWorkspace(target));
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
