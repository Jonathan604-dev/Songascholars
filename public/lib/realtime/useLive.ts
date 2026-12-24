"use client";

import * as React from "react";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation, subscribeConnected } from "@/lib/realtime/socket-client";

/**
 * Loads something from the server and keeps it fresh: it loads again when one of `entities`
 * changes, when the live connection opens, and when the person comes back to the page.
 * Data already on the screen stays there while loading, and also when loading again fails.
 */
export function useLive<T>(
  /** What is loaded, for example the user id. Null: nothing yet. */
  key: string | null | undefined,
  load: (fresh: boolean) => Promise<T>,
  entities: string[]
) {
  const [state, setState] = React.useState<{ key: string; data: T | null; error: string | null }>();
  const latest = React.useRef(0);
  const loadRef = React.useRef(load);
  React.useEffect(() => {
    loadRef.current = load;
  });

  const watched = entities.join(",");
  const reload = React.useCallback(
    async (fresh = true) => {
      if (!key) return;
      const run = ++latest.current;
      try {
        // The saved copy is old now, also for the next visit to the page
        if (fresh) await Promise.all(watched.split(",").map((name) => invalidateEntityCache(name)));
        const data = await loadRef.current(fresh);
        if (run === latest.current) setState({ key, data, error: null });
      } catch (err) {
        if (run !== latest.current) return;
        const error = err instanceof Error && err.message ? err.message : "Please try again.";
        setState((prev) => ({ key, data: prev?.key === key ? prev.data : null, error }));
      }
    },
    [key, watched]
  );

  React.useEffect(() => {
    void reload(false);
    const again = () => void reload(true);
    const stop = subscribeCacheInvalidation((event) => {
      if (watched.split(",").includes(event.entity)) again();
    });
    const stopConnected = subscribeConnected(again);
    window.addEventListener("focus", again);
    window.addEventListener("online", again);
    return () => {
      stop();
      stopConnected();
      window.removeEventListener("focus", again);
      window.removeEventListener("online", again);
    };
  }, [reload, watched]);

  const current = state?.key === key ? state : undefined;
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: !current,
    reload,
  };
}
