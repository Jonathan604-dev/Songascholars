"use client";

import * as React from "react";

const KEY = "songa-has-course";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Remembers whether this learner has a course, so the menu knows it on every page. */
export function rememberHasCourse(userId: string, hasCourse: boolean): void {
  const value = hasCourse ? userId : null;
  if (read() === value) return;
  try {
    if (value) window.localStorage.setItem(KEY, value);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private browsing: the menu then follows the account type
  }
  for (const listener of listeners) listener();
}

export function useHasCourse(userId: string | undefined): boolean {
  const remembered = React.useSyncExternalStore(subscribe, read, () => null);
  return Boolean(userId) && remembered === userId;
}
