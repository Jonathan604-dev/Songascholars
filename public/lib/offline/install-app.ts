"use client";

import * as React from "react";

/** Chrome and Android offer this event once. It is kept until the student presses the button. */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let saved: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    saved = event as InstallPrompt;
    tell();
  });
  window.addEventListener("appinstalled", () => {
    saved = null;
    tell();
  });
}

export function useInstallApp() {
  const prompt = React.useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => void listeners.delete(onChange);
    },
    () => saved,
    () => null
  );
  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    saved = null;
    tell();
  };
  return { canInstall: prompt !== null, install };
}
