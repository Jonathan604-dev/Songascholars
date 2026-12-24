"use client";

import * as React from "react";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

/**
 * Unsent work, kept for this learner until the browser tab is closed, so closing a window or
 * reloading the page loses nothing.
 */
export function useDraft<T>(name: string) {
  const userId = getActiveDemoUser(useDemoStore())?.id ?? "guest";
  const key = `songa-draft:${userId}:${name}`;
  return React.useMemo(
    () => ({
      read(): T | null {
        try {
          return JSON.parse(sessionStorage.getItem(key) ?? "null") as T | null;
        } catch {
          return null;
        }
      },
      /** Saves the draft; null removes it. */
      write(value: T | null) {
        try {
          if (value === null) sessionStorage.removeItem(key);
          else sessionStorage.setItem(key, JSON.stringify(value));
        } catch {
          // Storage is full or blocked: the work is still on the screen.
        }
      },
    }),
    [key]
  );
}
