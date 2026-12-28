"use client";

import * as React from "react";
import { RW, RW_PATTERNS } from "./rw";

export type Language = "en" | "rw";
const KEY = "songa-language";
const CHANGED = "songa-language-changed";

function read(): Language {
  // Staff use some of the same screens. Their portals are only in English.
  if (!window.location.pathname.startsWith("/applicant")) return "en";
  try {
    return window.localStorage.getItem(KEY) === "rw" ? "rw" : "en";
  } catch {
    return "en";
  }
}

export function setLanguage(language: Language): void {
  try {
    window.localStorage.setItem(KEY, language);
  } catch {
    // Private windows may not allow saving
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const PATTERNS = Object.keys(RW_PATTERNS).map((key) => ({
  test: new RegExp(
    `^${key
      .split(/\{\d\}/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("(.+)")}$`
  ),
  rw: RW_PATTERNS[key],
}));

/** Some texts arrive with the numbers already in them, such as "10 marks · 6 to pass". */
function toKinyarwanda(text: string): string {
  if (RW[text]) return RW[text];
  if (text.includes(" · ")) return text.split(" · ").map(toKinyarwanda).join(" · ");
  if (text.length > 200) return text;
  for (const { test, rw } of PATTERNS) {
    const match = test.exec(text);
    if (match) return rw.replace(/\{(\d)\}/g, (_, i: string) => match[Number(i) + 1]);
  }
  return text;
}

/** Numbers and names go in place of {0}, {1} and so on, because their order can differ. */
export function translate(
  language: Language,
  text: string | null | undefined,
  ...values: unknown[]
): string {
  if (!text) return "";
  const found = language === "rw" ? toKinyarwanda(text) : text;
  if (values.length === 0) return found;
  return found.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)] ?? ""));
}

export type Translate = (text: string | null | undefined, ...values: unknown[]) => string;

/** The language of the student pages, and `t` to show a text in it. */
export function useLanguage(): { language: Language; t: Translate } {
  const language = React.useSyncExternalStore<Language>(subscribe, read, () => "en");
  const t = React.useCallback<Translate>(
    (text, ...values) => translate(language, text, ...values),
    [language]
  );
  return { language, t };
}
