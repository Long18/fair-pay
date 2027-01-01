import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useDebounce } from "@/hooks/use-debounce";

/** What the admin is looking at lives in the URL, so a link can open it and Back returns to it. */
export function useAdminParams() {
  const [params, setParams] = useSearchParams();
  const latest = useRef(setParams);
  useEffect(() => {
    latest.current = setParams;
  });
  /** Keeps its identity, so an effect that writes does not run again when the URL changes. */
  const set = useCallback((changes: Record<string, string | null>) => {
    // The address bar is ahead of `params` when two changes land in one render
    const current = new URLSearchParams(window.location.search);
    const next = new URLSearchParams(current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() !== current.toString()) latest.current(next, { replace: true, preventScrollReset: true });
  }, []);
  return { params, set };
}

/** A filter that is typed: the field answers at once, the URL follows when the typing stops. */
export function useTypedParam(key: string) {
  const { params, set } = useAdminParams();
  const inUrl = params.get(key) ?? "";
  const [text, setText] = useState(inUrl);
  const [seen, setSeen] = useState(inUrl);
  const settled = useDebounce(text, 300);
  if (inUrl !== seen) {
    setSeen(inUrl);
    // Changed by a link or by "clear", not by this field
    if (inUrl !== settled) setText(inUrl);
  }
  useEffect(() => set({ [key]: settled }), [key, set, settled]);
  return { text, setText, settled };
}

/** Keeps the page of a list in the URL. */
export function usePageInUrl(page: number) {
  const { set } = useAdminParams();
  useEffect(() => set({ page: page > 1 ? String(page) : null }), [page, set]);
}

export const pageFromUrl = (params: URLSearchParams) => Math.max(1, Math.trunc(Number(params.get("page"))) || 1);
