import { useState, useCallback, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  SearchIcon,
  Loader2Icon,
  CheckCircle2Icon,
  XCircleIcon,
  AlertTriangleIcon,
  CopyIcon,
  ExternalLinkIcon,
  ImageIcon,
  RefreshCwIcon,
  TrashIcon,
  GlobeIcon,
  EyeIcon,
} from "@/components/ui/icons";
import { useAdminTranslation } from "../i18n";
import { AdminPageHeader } from "../components/AdminPageHeader";
import {
  buildShareUnfurl,
  looksLikeFairPayShareOrDeepLink,
  parseSlackShareUrl,
  previewDtoFromOgMeta,
  type ParsedShareUrl,
  type SlackUnfurlAttachment,
} from "../lib/slack-unfurl-preview";

// ─── Types ──────────────────────────────────────────────────────────

interface OgMeta {
  title: string | null;
  description: string | null;
  image: string | null;
  imageWidth: string | null;
  imageHeight: string | null;
  url: string | null;
  siteName: string | null;
  type: string | null;
  twitterCard: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: string | null;
}

interface LogEntry {
  id: number;
  timestamp: Date;
  level: "info" | "success" | "warn" | "error";
  message: string;
}

type CheckStatus = "idle" | "loading" | "success" | "error";

// ─── Helpers ────────────────────────────────────────────────────────

let logIdCounter = 0;

function createLog(level: LogEntry["level"], message: string): LogEntry {
  return { id: ++logIdCounter, timestamp: new Date(), level, message };
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}


function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseOgMeta(html: string): OgMeta {
  const get = (property: string): string | null => {
    // Match both property="..." and name="..." patterns
    const patterns = [
      new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']*)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${property}["']`, "i"),
      new RegExp(`<meta[^>]+name=["']${property}["'][^>]+content=["']([^"']*)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+name=["']${property}["']`, "i"),
    ];
    for (const re of patterns) {
      const match = html.match(re);
      if (match?.[1]) return decodeHtmlEntities(match[1]);
    }
    return null;
  };

  return {
    title: get("og:title"),
    description: get("og:description"),
    image: get("og:image"),
    imageWidth: get("og:image:width"),
    imageHeight: get("og:image:height"),
    url: get("og:url"),
    siteName: get("og:site_name"),
    type: get("og:type"),
    twitterCard: get("twitter:card"),
    twitterTitle: get("twitter:title"),
    twitterDescription: get("twitter:description"),
    twitterImage: get("twitter:image"),
  };
}

function isValidUrl(str: string): boolean {
  try {
    const url = new URL(str);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// ─── Sub-components ─────────────────────────────────────────────────

function StatusBadge({ status }: { status: CheckStatus }) {
  switch (status) {
    case "loading":
      return (
        <Badge variant="outline" className="gap-1.5 bg-[var(--status-info-bg)] text-[var(--status-info-foreground)] border-[var(--status-info-bg)]">
          <Loader2Icon className="h-3 w-3 animate-spin" />
          Checking…
        </Badge>
      );
    case "success":
      return (
        <Badge variant="outline" className="gap-1.5 bg-[var(--status-success-bg)] text-[var(--status-success-foreground)] border-[var(--status-success-bg)]">
          <CheckCircle2Icon className="h-3 w-3" />
          Valid
        </Badge>
      );
    case "error":
      return (
        <Badge variant="outline" className="gap-1.5 bg-[var(--status-error-bg)] text-[var(--status-error-foreground)] border-[var(--status-error-bg)]">
          <XCircleIcon className="h-3 w-3" />
          Error
        </Badge>
      );
    default:
      return null;
  }
}

function MetaRow({ label, value, warn }: { label: string; value: string | null; warn?: boolean }) {
  return (
    <div className="flex items-start gap-3 py-2 border-b border-border/40 last:border-0">
      <span className="text-xs font-mono text-muted-foreground w-36 shrink-0 pt-0.5">{label}</span>
      {value ? (
        <span className={cn("text-sm break-all", warn && "text-[var(--status-warning-foreground)]")}>
          {value}
        </span>
      ) : (
        <span className="text-sm text-muted-foreground/50 italic flex items-center gap-1">
          <AlertTriangleIcon className="h-3 w-3 text-[var(--status-warning-foreground)]" />
          Missing
        </span>
      )}
    </div>
  );
}

function OgImagePreview({ src, alt }: { src: string; alt: string }) {
  const { tAdmin } = useAdminTranslation();
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  return (
    <div className="relative w-full aspect-[1200/630] rounded-lg overflow-hidden border border-border bg-muted/30">
      {!loaded && !error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2Icon className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}
      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <XCircleIcon className="h-8 w-8" />
          <span className="text-sm">{tAdmin("ogPreview.failedImage")}</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          className={cn(
            "w-full h-full object-cover transition-opacity duration-300",
            loaded ? "opacity-100" : "opacity-0"
          )}
          onLoad={() => setLoaded(true)}
          onError={() => setError(true)}
        />
      )}
    </div>
  );
}

function LogLevelIcon({ level }: { level: LogEntry["level"] }) {
  switch (level) {
    case "success":
      return <CheckCircle2Icon className="h-3.5 w-3.5 text-[var(--status-success-foreground)] shrink-0" />;
    case "warn":
      return <AlertTriangleIcon className="h-3.5 w-3.5 text-[var(--status-warning-foreground)] shrink-0" />;
    case "error":
      return <XCircleIcon className="h-3.5 w-3.5 text-[var(--status-error-foreground)] shrink-0" />;
    default:
      return <GlobeIcon className="h-3.5 w-3.5 text-[var(--status-info-foreground)] shrink-0" />;
  }
}


// ─── Social Preview Cards ───────────────────────────────────────────

function FacebookPreview({ meta }: { meta: OgMeta }) {
  const { tAdmin } = useAdminTranslation();
  return (
    <div className="rounded-lg border border-border overflow-hidden bg-card max-w-md">
      {meta.image && (
        <div className="aspect-[1200/630] bg-muted">
          <img
            src={meta.image}
            alt="OG Preview"
            className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        </div>
      )}
      <div className="px-3 py-2.5 space-y-0.5 border-t border-border/40">
        <p className="text-[11px] text-muted-foreground uppercase tracking-wide truncate">
          {meta.siteName || new URL(meta.url || "https://example.com").hostname}
        </p>
        <p className="text-sm font-semibold text-foreground line-clamp-2 leading-snug">
          {meta.title || tAdmin("ogPreview.noTitle")}
        </p>
        {meta.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">{meta.description}</p>
        )}
      </div>
    </div>
  );
}

function TwitterPreview({ meta }: { meta: OgMeta }) {
  const { tAdmin } = useAdminTranslation();
  const title = meta.twitterTitle || meta.title;
  const description = meta.twitterDescription || meta.description;
  const image = meta.twitterImage || meta.image;

  return (
    <div className="rounded-xl border border-border overflow-hidden bg-card max-w-md">
      {image && (
        <div className="aspect-[2/1] bg-muted">
          <img
            src={image}
            alt="Twitter Preview"
            className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        </div>
      )}
      <div className="px-3 py-2.5 space-y-0.5">
        <p className="text-sm font-semibold text-foreground line-clamp-1">{title || tAdmin("ogPreview.noTitle")}</p>
        {description && (
          <p className="text-xs text-muted-foreground line-clamp-2">{description}</p>
        )}
        <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1">
          <GlobeIcon className="h-3 w-3" />
          {meta.url ? new URL(meta.url).hostname : "example.com"}
        </p>
      </div>
    </div>
  );
}

function SlackCardPreview({
  attachment,
  parsed,
}: {
  attachment: SlackUnfurlAttachment;
  parsed: NonNullable<ParsedShareUrl>;
}) {
  const { tAdmin } = useAdminTranslation();
  const [copiedBlocks, setCopiedBlocks] = useState(false);
  const blocksJson = JSON.stringify(attachment.blocks, null, 2);

  const handleCopyBlocks = useCallback(async () => {
    await navigator.clipboard.writeText(blocksJson);
    setCopiedBlocks(true);
    setTimeout(() => setCopiedBlocks(false), 2000);
  }, [blocksJson]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className="font-mono text-xs">
          {parsed.kind}
        </Badge>
        <Badge variant="outline" className="font-mono text-xs max-w-full truncate">
          {parsed.id}
        </Badge>
      </div>
      <div className="rounded-lg border border-border bg-card p-3 space-y-2 max-w-md">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {tAdmin("ogPreview.slackFallback")}
        </p>
        <p className="text-sm font-medium text-foreground break-words">
          {attachment.fallback || tAdmin("ogPreview.noTitle")}
        </p>
      </div>
      <div className="rounded-lg border border-border overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border/40 bg-muted/30">
          <span className="text-xs font-mono text-muted-foreground">
            {tAdmin("ogPreview.slackBlocks")}
          </span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={handleCopyBlocks}
                  aria-label={tAdmin("ogPreview.copyBlocks")}
                >
                  <CopyIcon
                    className={cn(
                      "h-3.5 w-3.5",
                      copiedBlocks && "text-[var(--status-success-foreground)]",
                    )}
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {copiedBlocks ? tAdmin("ogPreview.copied") : tAdmin("ogPreview.copyBlocks")}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <ScrollArea className="h-64 w-full">
          <pre className="p-3 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all text-foreground">
            {blocksJson}
          </pre>
        </ScrollArea>
      </div>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────

export function AdminOgPreview({ embedded = false }: { embedded?: boolean }) {
  const { tAdmin } = useAdminTranslation();
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<CheckStatus>("idle");
  const [meta, setMeta] = useState<OgMeta | null>(null);
  const [slackParsed, setSlackParsed] = useState<ParsedShareUrl>(null);
  const [slackAttachment, setSlackAttachment] = useState<SlackUnfurlAttachment | null>(null);
  const [slackIgnoredWarning, setSlackIgnoredWarning] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const logEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addLog = useCallback((level: LogEntry["level"], message: string) => {
    setLogs((prev) => [...prev, createLog(level, message)]);
    // Auto-scroll handled by useEffect below
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const handleCheck = useCallback(async () => {
    const trimmed = url.trim();
    if (!trimmed) return;

    if (!isValidUrl(trimmed)) {
      addLog("error", `Invalid URL: "${trimmed}". Must start with http:// or https://`);
      return;
    }

    setStatus("loading");
    setMeta(null);
    setSlackParsed(null);
    setSlackAttachment(null);
    setSlackIgnoredWarning(false);
    clearLogs();

    addLog("info", `Fetching: ${trimmed}`);
    // Must match api/_lib/bots.ts BOT_PATTERNS (facebookexternalhit)
    const crawlerUserAgent = "facebookexternalhit/1.1";

    try {
      // Do not follow redirects — share pages may 301/302, and we want THIS response's OG.
      const response = await fetch(trimmed, {
        redirect: "manual",
        headers: { "User-Agent": crawlerUserAgent },
      });

      addLog("info", `User-Agent: ${crawlerUserAgent}`);
      addLog("info", `HTTP ${response.status} ${response.statusText}`);

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        addLog(
          "warn",
          location
            ? `HTTP redirect offered → ${location} (not followed; parsing this response body if any)`
            : "HTTP redirect offered without Location (not followed)",
        );
      }

      // opaque-redirect responses may have no body; still attempt to read
      if (response.status === 0) {
        addLog("error", "Opaque redirect response — cannot read body. Try a FairPay /share/ URL.");
        setStatus("error");
        return;
      }

      if (!response.ok && !(response.status >= 300 && response.status < 400)) {
        addLog("error", `Request failed with status ${response.status}`);
        setStatus("error");
        return;
      }

      const contentType = response.headers.get("content-type") || "";
      addLog("info", `Content-Type: ${contentType}`);

      const html = await response.text();
      addLog("info", `Response size: ${(html.length / 1024).toFixed(1)} KB`);

      if (/http-equiv=["']?refresh/i.test(html)) {
        addLog(
          "warn",
          "HTML contains meta-refresh redirect — parsing THIS page’s OG (not following refresh target). Bots on /share/* should not receive meta-refresh after the share OG fix.",
        );
      }

      // Parse OG meta tags
      const parsed = parseOgMeta(html);
      setMeta(parsed);

      // Validate and log results
      let hasWarnings = false;

      if (parsed.title) {
        addLog("success", `og:title = "${parsed.title}"`);
      } else {
        addLog("warn", "Missing og:title");
        hasWarnings = true;
      }

      if (parsed.description) {
        addLog("success", `og:description = "${parsed.description}"`);
      } else {
        addLog("warn", "Missing og:description");
        hasWarnings = true;
      }

      if (parsed.image) {
        addLog("success", `og:image = ${parsed.image}`);

        // Try to load the image to verify it works
        addLog("info", "Verifying OG image loads…");
        try {
          const imgResponse = await fetch(parsed.image, { method: "HEAD" });
          if (imgResponse.ok) {
            const imgContentType = imgResponse.headers.get("content-type") || "unknown";
            addLog("success", `OG image OK (${imgContentType})`);
          } else {
            addLog("error", `OG image returned HTTP ${imgResponse.status}`);
            hasWarnings = true;
          }
        } catch {
          addLog("warn", "Could not verify OG image (CORS or network issue)");
        }
      } else {
        addLog("error", "Missing og:image — social previews will have no image");
        hasWarnings = true;
      }

      if (parsed.imageWidth && parsed.imageHeight) {
        const w = parseInt(parsed.imageWidth);
        const h = parseInt(parsed.imageHeight);
        if (w === 1200 && h === 630) {
          addLog("success", `Image dimensions: ${w}×${h} (recommended)`);
        } else {
          addLog("warn", `Image dimensions: ${w}×${h} (recommended: 1200×630)`);
          hasWarnings = true;
        }
      }

      if (parsed.twitterCard) {
        addLog("success", `twitter:card = "${parsed.twitterCard}"`);
      } else {
        addLog("warn", "Missing twitter:card");
        hasWarnings = true;
      }

      if (parsed.siteName) {
        addLog("info", `og:site_name = "${parsed.siteName}"`);
      }

      if (parsed.url) {
        addLog("info", `og:url = ${parsed.url}`);
      }

      // Slack Block Kit preview (same builders as server chat.unfurl)
      const slackUrl = parsed.url || trimmed;
      const slackShare = parseSlackShareUrl(slackUrl) ?? parseSlackShareUrl(trimmed);
      setSlackParsed(slackShare);
      if (slackShare) {
        const dto = previewDtoFromOgMeta(slackShare, parsed);
        const attachment = buildShareUnfurl(dto);
        setSlackAttachment(attachment);
        setSlackIgnoredWarning(false);
        addLog(
          "success",
          `Slack unfurl allowlisted (${slackShare.kind} ${slackShare.id}) — Block Kit preview ready`,
        );
      } else {
        setSlackAttachment(null);
        const warnIgnored =
          looksLikeFairPayShareOrDeepLink(trimmed) ||
          looksLikeFairPayShareOrDeepLink(slackUrl);
        setSlackIgnoredWarning(warnIgnored);
        if (warnIgnored) {
          addLog(
            "warn",
            "Slack app will ignore this URL (deep links are not unfurled)",
          );
        } else {
          addLog("info", "URL is outside Slack share allowlist — no Block Kit preview");
        }
      }

      // Summary
      if (hasWarnings) {
        addLog("warn", "Check completed with warnings — review items above");
      } else {
        addLog("success", "All OG meta tags look good ✓");
      }

      setStatus("success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      addLog("error", `Fetch failed: ${message}`);

      if (message.includes("CORS") || message.includes("Failed to fetch")) {
        addLog("info", "Tip: CORS errors are common for external URLs. Try with a FairPay share link.");
      }

      setStatus("error");
    }
  }, [url, addLog, clearLogs]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleCheck();
      }
    },
    [handleCheck]
  );

  const handleCopyMeta = useCallback(async () => {
    if (!meta) return;
    const text = Object.entries(meta)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [meta]);

  // Auto-scroll logs
  const scrollToBottom = useCallback(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  // Scroll when logs change
  const prevLogCount = useRef(0);
  useEffect(() => {
    if (logs.length !== prevLogCount.current) {
      prevLogCount.current = logs.length;
      requestAnimationFrame(scrollToBottom);
    }
  }, [logs.length, scrollToBottom]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tAdmin("ogPreview.title")}
        description={tAdmin("ogPreview.subtitle")}
        density={embedded ? "section" : "page"}
      />

      {/* ── URL Input ───────────────────────────────────────────── */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                ref={inputRef}
                type="url"
                placeholder="https://long-pay.vercel.app/api/share/expense?id=..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={handleKeyDown}
                className="pl-10 h-11 font-mono text-sm"
                aria-label="URL to check"
              />
            </div>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={handleCheck}
                    disabled={status === "loading" || !url.trim()}
                    className="h-11 px-5 gap-2"
                  >
                    {status === "loading" ? (
                      <Loader2Icon className="h-4 w-4 animate-spin" />
                    ) : (
                      <EyeIcon className="h-4 w-4" />
                    )}
                    <span className="hidden sm:inline">{tAdmin("ogPreview.check")}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{tAdmin("ogPreview.check")}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          {/* Quick links */}
          <div className="flex flex-wrap gap-2 mt-3">
            <span className="text-xs text-muted-foreground pt-0.5">{tAdmin("ogPreview.quickTest")}</span>
            {[
              { label: "Share Expense", path: "/share/expenses/" },
              { label: "Share Debt", path: "/share/debts/" },
              { label: "Share Group", path: "/share/groups/" },
              { label: "Share Friend", path: "/share/friends/" },
              { label: "Share Profile", path: "/share/profiles/" },
              { label: "Share Invite", path: "/share/invite?code=DEMO" },
              { label: "OG Expense", path: "/api/og/expense?id=" },
              { label: "OG Debt", path: "/api/og/debt?counterparty_id=" },
            ].map((item) => (
              <button
                key={item.path}
                type="button"
                className="text-xs text-primary hover:underline underline-offset-2"
                onClick={() => {
                  const base = window.location.origin;
                  setUrl(`${base}${item.path}`);
                  inputRef.current?.focus();
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── Results ─────────────────────────────────────────────── */}
      {meta && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: OG Image + Meta Tags */}
          <div className="space-y-4">
            {/* OG Image */}
            {meta.image && (
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <ImageIcon className="h-4 w-4" />
                      OG Image
                    </CardTitle>
                    <div className="flex items-center gap-1">
                      {meta.imageWidth && meta.imageHeight && (
                        <Badge variant="secondary" className="text-xs font-mono">
                          {meta.imageWidth}×{meta.imageHeight}
                        </Badge>
                      )}
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => window.open(meta.image!, "_blank")}
                            >
                              <ExternalLinkIcon className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{tAdmin("ogPreview.openImage")}</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <OgImagePreview src={meta.image} alt={meta.title || "OG Image"} />
                </CardContent>
              </Card>
            )}

            {/* Meta Tags */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{tAdmin("ogPreview.metaTags")}</CardTitle>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={status} />
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={handleCopyMeta}
                          >
                            <CopyIcon className={cn("h-3.5 w-3.5", copied && "text-[var(--status-success-foreground)]")} />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{copied ? tAdmin("ogPreview.copied") : tAdmin("ogPreview.copyMeta")}</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="divide-y divide-border/40">
                  <MetaRow label="og:title" value={meta.title} />
                  <MetaRow label="og:description" value={meta.description} />
                  <MetaRow label="og:image" value={meta.image} />
                  <MetaRow label="og:image:width" value={meta.imageWidth} />
                  <MetaRow label="og:image:height" value={meta.imageHeight} />
                  <MetaRow label="og:url" value={meta.url} />
                  <MetaRow label="og:site_name" value={meta.siteName} />
                  <MetaRow label="og:type" value={meta.type} />
                  <MetaRow label="twitter:card" value={meta.twitterCard} />
                  <MetaRow label="twitter:title" value={meta.twitterTitle} />
                  <MetaRow label="twitter:description" value={meta.twitterDescription} />
                  <MetaRow label="twitter:image" value={meta.twitterImage} />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right: Social Previews */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Facebook / Open Graph</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <FacebookPreview meta={meta} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Twitter / X</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <TwitterPreview meta={meta} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{tAdmin("ogPreview.slackCard")}</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                {slackParsed && slackAttachment ? (
                  <SlackCardPreview attachment={slackAttachment} parsed={slackParsed} />
                ) : slackIgnoredWarning ? (
                  <div className="flex items-start gap-2 rounded-lg border border-[var(--status-warning-bg)] bg-[var(--status-warning-bg)]/40 px-3 py-2.5 text-sm text-[var(--status-warning-foreground)]">
                    <AlertTriangleIcon className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{tAdmin("ogPreview.slackIgnored")}</span>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {tAdmin("ogPreview.slackNotAllowlisted")}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ── Terminal / Log Panel ─────────────────────────────────── */}
      <Card className="overflow-hidden">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2 font-mono">
              <span className="text-zinc-400">❯</span>
              {tAdmin("ogPreview.console")}
              {logs.length > 0 && (
                <Badge variant="secondary" className="text-xs font-mono ml-1">
                  {logs.length}
                </Badge>
              )}
            </CardTitle>
            <div className="flex items-center gap-1">
              {status !== "idle" && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={handleCheck}
                        disabled={status === "loading"}
                      >
                        <RefreshCwIcon className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{tAdmin("ogPreview.recheck")}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {logs.length > 0 && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={clearLogs}
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{tAdmin("ogPreview.clearLogs")}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="h-64 w-full">
            <div className="bg-zinc-950 dark:bg-zinc-950/80 text-zinc-100 font-mono text-xs leading-relaxed p-4 min-h-full">
              {logs.length === 0 ? (
                <div className="flex items-center justify-center h-48 text-zinc-500">
                  <span>{tAdmin("ogPreview.pasteUrlPrompt")}</span>
                </div>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2 py-0.5 hover:bg-zinc-900/50 px-1 -mx-1 rounded">
                    <span className="text-zinc-600 shrink-0 select-none">{formatTime(log.timestamp)}</span>
                    <LogLevelIcon level={log.level} />
                    <span
                      className={cn(
                        "break-all",
                        log.level === "success" && "text-[var(--status-success-foreground)]",
                        log.level === "warn" && "text-[var(--status-warning-foreground)]",
                        log.level === "error" && "text-[var(--status-error-foreground)]",
                        log.level === "info" && "text-zinc-300"
                      )}
                    >
                      {log.message}
                    </span>
                  </div>
                ))
              )}
              <div ref={logEndRef} />
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}
