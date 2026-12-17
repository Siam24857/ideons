"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Returns the current browser URL without hydration mismatches: the server
 * snapshot uses the fallback path, then React switches to the real URL after
 * hydration. Components re-render on navigation because their route props
 * change, at which point the latest URL is read.
 */
export function useCurrentUrl(fallback = "") {
  return useSyncExternalStore(
    subscribe,
    () => (typeof window !== "undefined" ? window.location.href : fallback),
    () => fallback
  );
}
