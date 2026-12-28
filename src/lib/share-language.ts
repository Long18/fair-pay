import i18n from "i18next";

/**
 * Previews of shared links are Vietnamese unless the link says otherwise,
 * so only someone using the app in English adds `lang` to it.
 */
export function withShareLanguage(input: string, language = i18n.resolvedLanguage ?? i18n.language): string {
  if (!language?.startsWith("en") || !/^(https?:\/\/[^/]+)?\/share\//.test(input)) return input;
  const [address, hash] = input.split("#");
  return `${address}${address.includes("?") ? "&" : "?"}lang=en${hash ? `#${hash}` : ""}`;
}
