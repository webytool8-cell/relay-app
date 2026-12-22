"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Screens live in the URL hash (#/clients/C004), so the whole app is a single
 * page that the service worker can serve offline, whichever screen was open.
 */
function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}
const read = () => window.location.hash.slice(1) || "/";

export interface Route {
  hash: string;
  segments: string[];
  params: URLSearchParams;
}
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, read, () => "/");
  const [path, query] = hash.split("?");
  return { hash, segments: path.split("/").filter(Boolean), params: new URLSearchParams(query) };
}

const positions = new Map<string, number>();
let forward = false;

/** Call when following a link, so the next screen opens at the top. */
export const markForward = () => {
  forward = true;
};
export const go = (path: string) => {
  markForward();
  window.location.hash = path;
};
/** Changes the URL without adding a Back step, e.g. for filters. */
export const replace = (path: string) => window.location.replace(`#${path}`);

/** New screens open at the top; going back returns to where you were. */
export function useScrollMemory(hash: string) {
  useEffect(() => {
    history.scrollRestoration = "manual";
  }, []);
  useEffect(() => {
    window.scrollTo(0, forward ? 0 : (positions.get(hash) ?? 0));
    forward = false;
    const onScroll = () => positions.set(hash, window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [hash]);
}
