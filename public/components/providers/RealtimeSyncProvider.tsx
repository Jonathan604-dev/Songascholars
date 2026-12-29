"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { siteConfig } from "@/lib/config/site.config";
import { liveCoordinatorApi, livePublicApi } from "@/lib/api/live-services";
import {
  mergePublicPrograms,
  normalizeArticle,
  normalizeEvent,
  normalizeOpportunity,
  normalizeProduct,
  normalizePublicActivity,
  normalizePublicProgram,
  type Row,
} from "@/lib/api/public-normalizers";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { syncMentorWorkspace } from "@/lib/api/mentor-sync";
import {
  STAFF_SOURCES,
  STAFF_SYNC_ROLES,
  ownedByStaff,
  registerWorkspaceRefresher,
  syncStaffWorkspace,
} from "@/lib/api/staff-sync";
import { normalizeTestimonial } from "@/lib/api/staff-normalizers";
import { DEMO_STORAGE_KEY, useDemoStore } from "@/lib/store/demo-store";
import { applyThemeMode, getStoredThemeMode } from "@/lib/utils/theme";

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
  if (Array.isArray(res)) return res as T[];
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
  const session = useDemoStore((s) => s.session);

  // 0. Apply persisted Light / Dark theme mode immediately on mount
  React.useEffect(() => {
    applyThemeMode(getStoredThemeMode());
  }, []);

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

  // 2. Live Public API SWR sync + Socket.IO real-time invalidation + cross-tab sync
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
              .getAllOpportunities()
              .then((res) => {
                const items = extractList<Row>(res);
                if (!cancelled && items && items.length > 0 && !ownedByStaff("opportunities")) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    opportunities: items.map(normalizeOpportunity),
                  }));
                }
              })
              .catch(() => {})
          );
        }

        if (shouldSyncAll) {
          tasks.push(
            livePublicApi
              .getPrograms()
              .then((res) => {
                const rows = extractList<Row>(res);
                if (!cancelled && rows && rows.length > 0) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    programs: mergePublicPrograms(
                      prev.programs,
                      rows.map(normalizePublicProgram)
                    ),
                    activities: rows.flatMap((p) =>
                      (Array.isArray(p.activities) ? (p.activities as Row[]) : []).map(
                        normalizePublicActivity
                      )
                    ),
                  }));
                }
              })
              .catch(() => {})
          );
        }

        if (shouldSyncAll || entity === "events") {
          tasks.push(
            livePublicApi
              .getEvents("?pageSize=50")
              .then((res) => {
                const items = extractList<Row>(res);
                if (!cancelled && items && items.length > 0 && !ownedByStaff("events")) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    events: items.map(normalizeEvent),
                  }));
                }
              })
              .catch(() => {})
          );
        }

        if (shouldSyncAll || entity === "cms") {
          tasks.push(
            livePublicApi
              .getNews("?pageSize=50")
              .then((res) => {
                const items = extractList<Row>(res);
                if (!cancelled && items && items.length > 0 && !ownedByStaff("articles")) {
                  useDemoStore.getState().updateDb((prev) => {
                    // The list omits article bodies: keep any body already fetched by slug
                    const bodies = new Map(prev.articles.map((a) => [a.id, a.body]));
                    return {
                      ...prev,
                      articles: items.map((row) => {
                        const a = normalizeArticle(row);
                        return a.body ? a : { ...a, body: bodies.get(a.id) ?? "" };
                      }),
                    };
                  });
                }
              })
              .catch(() => {})
          );

          // CMS-managed site copy and approved (safeguarded) testimonials
          tasks.push(
            livePublicApi
              .getBootstrap()
              .then((res) => {
                const boot = (res ?? {}) as Row;
                const content = boot.publicContent;
                const testimonials = Array.isArray(boot.testimonials)
                  ? (boot.testimonials as Row[])
                  : null;
                if (cancelled) return;
                useDemoStore.getState().updateDb((prev) => ({
                  ...prev,
                  ...(content && typeof content === "object"
                    ? { publicContent: { ...prev.publicContent, ...(content as object) } }
                    : {}),
                  ...(testimonials && !ownedByStaff("testimonials")
                    ? {
                        testimonials: testimonials.map((t) =>
                          normalizeTestimonial({
                            ...t,
                            status: "approved",
                            verified: true,
                            consent_recorded: true,
                            is_minor: false,
                          })
                        ),
                      }
                    : {}),
                }));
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
                const items = extractList<Row>(res);
                if (!cancelled && items && items.length > 0 && !ownedByStaff("products")) {
                  useDemoStore.getState().updateDb((prev) => ({
                    ...prev,
                    products: items.map(normalizeProduct),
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

    void syncPublicFromBackend();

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

    const handleFocusOrOnline = () => {
      void syncPublicFromBackend();
    };
    window.addEventListener("focus", handleFocusOrOnline);
    window.addEventListener("online", handleFocusOrOnline);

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

  // 2b. Mentor workspace sync (cohorts, sessions, attendance, materials, grading, messages)
  React.useEffect(() => {
    if (siteConfig.demoMode || !session?.userId || session.role !== "mentor") return;
    const userId = session.userId;
    void syncMentorWorkspace(userId).catch(() => {});
    const unsubscribe = subscribeCacheInvalidation((event) => {
      if (["learning", "programs", "applications", "messages"].includes(String(event.entity))) {
        void syncMentorWorkspace(userId).catch(() => {});
      }
    });
    const onFocus = () => void syncMentorWorkspace(userId).catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [session?.userId, session?.role]);

  // 3. Authenticated Coordinator / Admin workspace sync from live Neon PostgreSQL
  React.useEffect(() => {
    if (siteConfig.demoMode || !session?.userId) return;
    if (
      session.role !== "coordinator" &&
      session.role !== "manager" &&
      session.role !== "admin" &&
      session.role !== "super_admin"
    ) {
      return;
    }

    let cancelled = false;

    const syncWorkspace = async (skipCache = false) => {
      if (cancelled) return;
      try {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
          session.userId,
          skipCache
        );
        if (cancelled || !ws) return;

        useDemoStore.getState().updateDb((prev) => {
          const incomingUsers = Array.isArray(ws.users)
            ? (ws.users as typeof prev.users)
            : [];
          const mergedUsersMap = new Map(prev.users.map((u) => [u.id, u]));
          for (const u of incomingUsers) {
            mergedUsersMap.set(u.id, {
              ...(mergedUsersMap.get(u.id) ?? {}),
              ...u,
            });
          }

          return {
            ...prev,
            users: Array.from(mergedUsersMap.values()),
            programs: Array.isArray(ws.programs)
              ? (ws.programs as typeof prev.programs)
              : prev.programs,
            activities: Array.isArray(ws.activities)
              ? (ws.activities as typeof prev.activities)
              : prev.activities,
            cohorts: Array.isArray(ws.cohorts)
              ? (ws.cohorts as typeof prev.cohorts)
              : prev.cohorts,
            opportunities: Array.isArray(ws.opportunities)
              ? (ws.opportunities as typeof prev.opportunities)
              : prev.opportunities,
            applications: Array.isArray(ws.applications)
              ? (ws.applications as typeof prev.applications)
              : prev.applications,
            enrollments: Array.isArray(ws.enrollments)
              ? (ws.enrollments as typeof prev.enrollments)
              : prev.enrollments,
            trainingSessions: Array.isArray(ws.trainingSessions)
              ? (ws.trainingSessions as typeof prev.trainingSessions)
              : prev.trainingSessions,
            attendanceRecords: Array.isArray(ws.attendanceRecords)
              ? (ws.attendanceRecords as typeof prev.attendanceRecords)
              : prev.attendanceRecords,
            // Admins load every event from the staff list; this copy has only program events.
            events: Array.isArray(ws.events) && !STAFF_SOURCES[session.role]?.includes("events")
              ? (ws.events as typeof prev.events)
              : prev.events,
            eventRegistrations: Array.isArray(ws.eventRegistrations)
              ? (ws.eventRegistrations as typeof prev.eventRegistrations)
              : prev.eventRegistrations,
            announcements: Array.isArray(ws.announcements)
              ? (ws.announcements as typeof prev.announcements)
              : prev.announcements,
            notifications: Array.isArray(ws.notifications)
              ? (ws.notifications as typeof prev.notifications)
              : prev.notifications,
            // Admins load the full history from the staff list; this copy has only a part of it.
            auditLogs: Array.isArray(ws.auditLogs) && !STAFF_SOURCES[session.role]?.includes("auditLogs")
              ? (ws.auditLogs as typeof prev.auditLogs)
              : prev.auditLogs,
            platformSettings: {
              ...prev.platformSettings,
              coordinatorsCanApproveApplications:
                ws.coordinatorsCanApproveApplications === true,
            },
          };
        });
        useDemoStore.setState({ workspaceUserId: session.userId });
      } catch {
        // Non-fatal: keep existing cached data if offline
      }
    };

    void syncWorkspace(false);
    registerWorkspaceRefresher(() => syncWorkspace(true));

    const unsubInvalidate = subscribeCacheInvalidation(() => {
      void syncWorkspace(true);
    });
    const onFocus = () => void syncWorkspace(false);
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      registerWorkspaceRefresher(null);
      unsubInvalidate();
      window.removeEventListener("focus", onFocus);
    };
  }, [session?.userId, session?.role]);

  // 4. Staff portals (manager, content, finance, admin, super admin): CMS,
  // finance and governance lists, per the role's backend permissions
  React.useEffect(() => {
    if (siteConfig.demoMode || !session?.userId) return;
    if (!STAFF_SYNC_ROLES.includes(session.role)) return;
    const { role, userId } = session;
    const sync = () => void syncStaffWorkspace(role, userId).catch(() => {});
    sync();
    const unsubscribe = subscribeCacheInvalidation(sync);
    window.addEventListener("focus", sync);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.userId, session?.role]);

  return null;
}
