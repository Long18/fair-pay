import i18n from "i18next";

const MINUTE_MS = 60_000;

/**
 * Chat apps remember the preview of an address they have seen, sometimes for weeks.
 * The minute of sharing in the address makes them look again.
 */
export function withShareVersion(input: string, now = Date.now()): string {
  if (!/^(https?:\/\/[^/]+)?\/share\//.test(input)) return input;
  const [address, hash] = input.split("#");
  if (/[?&]v=/.test(address)) return input;
  const version = Math.floor(now / MINUTE_MS).toString(36);
  return `${address}${address.includes("?") ? "&" : "?"}v=${version}${hash ? `#${hash}` : ""}`;
}

/**
 * Previews of shared links are Vietnamese unless the link says otherwise,
 * so only someone using the app in English adds `lang` to it.
 */
export function withShareLanguage(input: string, language = i18n.resolvedLanguage ?? i18n.language): string {
  if (!language?.startsWith("en") || !/^(https?:\/\/[^/]+)?\/share\//.test(input)) return input;
  const [address, hash] = input.split("#");
  return `${address}${address.includes("?") ? "&" : "?"}lang=en${hash ? `#${hash}` : ""}`;
}
