import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gooeyToast as toast } from "goey-toast";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CopyIcon, Trash2Icon } from "@/components/ui/icons";
import { useHaptics } from "@/hooks/use-haptics";
import { dateUtils } from "@/lib/date-utils";
import { journeyTracking } from "@/lib/journey-tracking";
import { supabaseClient } from "@/utility/supabaseClient";

interface ReadKey {
  id: string;
  label: string | null;
  token_hint: string | null;
  expires_at: string | null;
  last_used_at: string | null;
}

const QUERY_KEY = ["read-keys"];

/** What the user pastes into an AI chat or an agent. */
const buildPrompt = (token: string) =>
  `GET ${window.location.origin}/api/debt/my-ledger?from=YYYY-MM-DD&to=YYYY-MM-DD\nAuthorization: Bearer ${token}`;

/** Keys that let an AI or a script read, and only read, the user's own ledger. */
export function ReadKeyManager() {
  const { t } = useTranslation();
  const { tap, success } = useHaptics();
  const queryClient = useQueryClient();
  const [label, setLabel] = useState("");
  const [newToken, setNewToken] = useState<string | null>(null);

  const { data: keys = [] } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async (): Promise<ReadKey[]> => {
      const { data, error } = await supabaseClient
        .from("api_secrets")
        .select("id, label, token_hint, expires_at, last_used_at")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });
  const onError = () => toast.error(t("settings.readKeys.failed", "That did not work. Try again."));

  const createKey = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabaseClient.rpc("create_read_key", { p_label: label.trim() || null });
      if (error) throw new Error(error.message);
      return (data as { token: string }).token;
    },
    onSuccess: (token) => {
      success();
      setNewToken(token);
      setLabel("");
      journeyTracking.trackEvent({
        event_name: "read_key_created",
        event_category: "settings",
        page_path: window.location.pathname,
        flow_name: "settings",
        step_name: "read-key",
      });
      void refresh();
    },
    onError,
  });

  const deleteKey = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabaseClient.from("api_secrets").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError,
  });

  const copy = async (text: string) => {
    tap();
    await navigator.clipboard.writeText(text);
    toast.success(t("settings.readKeys.copied", "Copied"));
  };

  return (
    <div className="space-y-4">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          createKey.mutate();
        }}
      >
        <Input
          value={label}
          maxLength={60}
          className="h-11"
          placeholder={t("settings.readKeys.labelPlaceholder", "Name, for example ChatGPT")}
          aria-label={t("settings.readKeys.label", "Key name")}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Button type="submit" className="min-h-11 shrink-0" disabled={createKey.isPending || keys.length >= 10}>
          {t("settings.readKeys.create", "Create key")}
        </Button>
      </form>

      {newToken && (
        <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-sm font-medium">
            {t("settings.readKeys.shownOnce", "Copy this now. The key is not shown again.")}
          </p>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-background p-2 text-xs">{buildPrompt(newToken)}</pre>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void copy(buildPrompt(newToken))}>
            <CopyIcon className="h-4 w-4" />
            {t("settings.readKeys.copy", "Copy")}
          </Button>
        </div>
      )}

      {keys.length > 0 && (
        <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
          {keys.map((key) => (
            <li key={key.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {key.label || t("settings.readKeys.unnamed", "Unnamed key")} <span className="font-normal text-muted-foreground">…{key.token_hint}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {[
                    key.expires_at && t("settings.readKeys.expires", "Expires {{date}}", { date: dateUtils.formatShort(key.expires_at) }),
                    key.last_used_at
                      ? t("settings.readKeys.lastUsed", "Last used {{date}}", { date: dateUtils.formatShort(key.last_used_at) })
                      : t("settings.readKeys.neverUsed", "Never used"),
                  ].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 text-destructive"
                aria-label={t("settings.readKeys.delete", "Delete key")}
                disabled={deleteKey.isPending}
                onClick={() => { tap(); deleteKey.mutate(key.id); }}
              >
                <Trash2Icon className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
