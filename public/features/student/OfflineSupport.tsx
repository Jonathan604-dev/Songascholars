"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";
import "@/lib/offline/install-app";
import { useLanguage } from "@/lib/i18n/useLanguage";

const PAGES = "songa-pages-v1";
const FILES = "songa-files-v1";

/** The way to every course, so it is kept even when the student did not open it yet. */
const COURSES_PAGE = "/applicant/my-courses";

/** Keeps a page and the program files it needs, also when a link in the menu opened it. */
async function keepPage(path: string) {
  const pages = await caches.open(PAGES);
  const response = await fetch(path, { headers: { Accept: "text/html" } });
  if (!response.ok || response.redirected) return;
  await pages.put(path, response.clone());
  const named = (await response.text()).match(/\/_next\/static\/[^"'\\\s)]+/g) ?? [];
  // Files loaded before the helper started are not kept yet.
  const loaded = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => name.startsWith(`${window.location.origin}/_next/static/`));
  const files = await caches.open(FILES);
  await Promise.all(
    Array.from(new Set([...named, ...loaded])).map(async (name) => {
      if (!(await files.match(name))) await files.add(name).catch(() => undefined);
    })
  );
}

/** Makes the student pages work without internet, and says so while there is none. */
export function OfflineSupport() {
  const { t } = useLanguage();
  const pathname = usePathname() || "/applicant";
  const online = React.useSyncExternalStore(
    (onChange) => {
      window.addEventListener("online", onChange);
      window.addEventListener("offline", onChange);
      return () => {
        window.removeEventListener("online", onChange);
        window.removeEventListener("offline", onChange);
      };
    },
    () => navigator.onLine,
    () => true
  );

  React.useEffect(() => {
    // While building the website, kept files would hide changes.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let stopped = false;
    // Waits until the page itself has finished loading.
    const timer = window.setTimeout(() => {
      void navigator.serviceWorker
        .register("/sw.js")
        .then(async () => {
          if (stopped || !navigator.onLine) return;
          await keepPage(pathname);
          if (!(await caches.match(COURSES_PAGE))) await keepPage(COURSES_PAGE);
        })
        .catch(() => undefined);
    }, 3000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [pathname]);

  if (online) return null;
  return (
    <p
      role="status"
      className="mb-4 flex items-center gap-2 rounded-[10px] border border-[#B45309]/30 bg-[#FEF3C7] px-4 py-3 text-sm font-medium text-[#92400E]"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      {t("You have no internet. You can read lessons you opened before. Videos and quizzes need internet.")}
    </p>
  );
}
