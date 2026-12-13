"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { siteConfig } from "@/lib/config/site.config";
import { livePublicApi } from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { DEMO_STORAGE_KEY, useDemoStore } from "@/lib/store/demo-store";

const PREFETCH_ROUTES = [
  "/",
  "/about",
  "/programs",
  "/programs/leadership-academy",
  "/programs/girls-initiative",
  "/opportunities",
  "/events",
  "/news",
  "/contact",
  "/login",
  "/register",
] as const;

type UnknownRecord = Record<string, unknown>;

function extractList<T>(res: unknown): T[] | null {
  if (!res || typeof res !== "object") return null;
  const obj = res as UnknownRecord;
  if (Array.isArray(obj.data)) return obj.data as T[];
  if (obj.data && typeof obj.data === "object") {
    const nested = obj.data as UnknownRecord;
    if (Array.isArray(nested.items)) return nested.items as T[];
  }
  if (Array.isArray(obj.items)) return obj.items as T[];
  return null;
}

export function RealtimeSyncProvider() {
  const router = useRouter();
  const hasPrefetchedRef = React.useRef(false);

  // 1. Background idle route prefetching for instant page transitions
  React.useEffect(() => {
    if (hasPrefetchedRef.current) return;
    hasPrefetchedRef.current = true;

    const prefetchAll = () => {
      for (const route of PREFETCH_ROUTES) {
        try {
          router.prefetch(route);
        } catch {
          // Ignore prefetch errors
        }
      }
    };

    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = window.requestIdleCallback(prefetchAll, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(prefetchAll, 300);
    return () => clearTimeout(timer);
  }, [router]);

  // 2. Live API SWR sync + Socket.IO real-time invalidation + cross-tab sync
  React.useEffect(() => {
    let cancelled = false;

    const syncPublicFromBackend = async (entity?: string) => {
      if (siteConfig.demoMode || cancelled) return;
      try {
        const shouldSyncAll = !entity || entity === "cms" || entity === "programs";
        const tasks: Array<Promise<void>> = [];

        if (shouldSyncAll || entity === "opportunities") {
          tasks.push(
            livePublicApi
              .getOpportunities()
              .then((res) => {
                const items = extractList(res);
                if (!cancelled && items && items.length > 0) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    opportunities: items as typeof prev.opportunities,
                  }));
                }
              })
              .catch(() => {})
          );
        }

        if (shouldSyncAll || entity === "events") {
          tasks.push(
            livePublicApi
              .getEvents()
              .then((res) => {
                const items = extractList(res);
                if (!cancelled && items && items.length > 0) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    events: items as typeof prev.events,
                  }));
                }
              })
              .catch(() => {})
          );
        }

        if (shouldSyncAll || entity === "cms") {
          tasks.push(
            livePublicApi
              .getNews()
              .then((res) => {
                const items = extractList(res);
                if (!cancelled && items && items.length > 0) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    articles: items as typeof prev.articles,
                  }));
                }
              })
              .catch(() => {})
          );

          tasks.push(
            livePublicApi
              .getFaq()
              .then((res) => {
                const items = extractList(res);
                if (!cancelled && items && items.length > 0) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    publicContent: {
                      ...prev.publicContent,
                      faq: items as typeof prev.publicContent.faq,
                    },
                  }));
                }
              })
              .catch(() => {})
          );
        }

        if (shouldSyncAll || entity === "shop") {
          tasks.push(
            livePublicApi
              .getShopProducts()
              .then((res) => {
                const items = extractList(res);
                if (!cancelled && items && items.length > 0) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    products: items as typeof prev.products,
                  }));
                }
              })
              .catch(() => {})
          );
        }

        await Promise.all(tasks);
      } catch {
        // Non-fatal: keep cached store data on temporary network loss
      }
    };

    // Hydrate immediately from SWR IndexedDB cache + revalidate with backend ETag
    void syncPublicFromBackend();

    // Connect live Socket.IO for instant real-time updates
    let unsubscribeInvalidate: (() => void) | null = null;
    let unsubscribeNotifications: (() => void) | null = null;

    if (!siteConfig.demoMode) {
      connectRealtimeSocket();
      unsubscribeInvalidate = subscribeCacheInvalidation((event) => {
        void syncPublicFromBackend(event.entity);
      });
      unsubscribeNotifications = subscribeLiveNotifications((event) => {
        if (event?.title) {
          toast.info(String(event.title));
        }
      });
    }

    // Revalidate on window focus / reconnect for always-fresh data
    const handleFocusOrOnline = () => {
      void syncPublicFromBackend();
    };
    window.addEventListener("focus", handleFocusOrOnline);
    window.addEventListener("online", handleFocusOrOnline);

    // Instant cross-tab sync when admin updates data in another tab
    const handleStorage = (event: StorageEvent) => {
      if (event.key === DEMO_STORAGE_KEY && event.newValue) {
        try {
          void useDemoStore.persist?.rehydrate?.();
        } catch {
          // Ignore rehydrate error
        }
      }
    };
    window.addEventListener("storage", handleStorage);

    return () => {
      cancelled = true;
      unsubscribeInvalidate?.();
      unsubscribeNotifications?.();
      window.removeEventListener("focus", handleFocusOrOnline);
      window.removeEventListener("online", handleFocusOrOnline);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  return null;
}
