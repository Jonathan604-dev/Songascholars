"use client";

import * as React from "react";

/**
 * How far this person had read at their last visit, so newer things can be marked as new.
 * Kept in the browser. Null until known; on the very first visit nothing is marked.
 */
export function useSeenUntil(name: string | null, newest: string | null): string | null {
  const [seen, setSeen] = React.useState<string | null>(null);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (!name || newest === null) return;
    const key = `songa-seen:${name}`;
    try {
      if (!started.current) {
        started.current = true;
        // Read now: the line below replaces what was stored.
        const before = localStorage.getItem(key) ?? newest;
        setTimeout(() => setSeen(before), 0);
      }
      localStorage.setItem(key, newest);
    } catch {
      // Storage is blocked: nothing is marked as new.
    }
  }, [name, newest]);

  return seen;
}
