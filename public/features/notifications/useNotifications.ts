"use client";

import * as React from "react";
import { toast } from "sonner";
import { liveNotificationsApi } from "@/lib/api/live-services";
import { siteConfig } from "@/lib/config/site.config";
import {
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { Notification } from "@/types";

type Row = Record<string, unknown>;

export function toNotification(row: Row, userId: string): Notification {
  return {
    id: String(row.id),
    userId,
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    category: String(row.category ?? "System") as Notification["category"],
    read: Boolean(row.read_at),
    link: row.link ? String(row.link) : undefined,
    createdAt: String(row.created_at ?? ""),
  };
}

function storeNotifications(update: (items: Notification[]) => Notification[]) {
  useDemoStore.getState().updateDb((db) => ({
    ...db,
    notifications: update(db.notifications),
  }));
}

// The bell and the notifications page can be open together: they share one request.
let running: { userId: string; fresh: boolean; done: Promise<void> } | null = null;

function loadNotifications(userId: string, fresh: boolean): Promise<void> {
  if (running?.userId === userId && (running.fresh || !fresh)) return running.done;
  const done = liveNotificationsApi
    .list<{ items?: Row[] }>(userId, fresh)
    .then((res) => {
      if (useDemoStore.getState().session?.userId !== userId) return;
      const items = (res?.items ?? []).map((row) => toNotification(row, userId));
      storeNotifications(() => items);
    })
    .finally(() => {
      if (running?.done === done) running = null;
    });
  running = { userId, fresh, done };
  return done;
}

/** The signed-in person's notifications, kept up to date while the page is open. */
export function useNotifications() {
  const state = useDemoStore();
  const userId = getActiveDemoUser(state)?.id;
  const [loading, setLoading] = React.useState(!siteConfig.demoMode);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (!userId || siteConfig.demoMode) return;
    let active = true;
    const load = (fresh: boolean) =>
      loadNotifications(userId, fresh)
        .then(() => active && setFailed(false))
        .catch(() => active && setFailed(true))
        .finally(() => active && setLoading(false));
    void load(false);
    const stopAlerts = subscribeLiveNotifications(() => void load(true));
    const stopCache = subscribeCacheInvalidation((event) => {
      if (event.entity === "notifications") void load(true);
    });
    return () => {
      active = false;
      stopAlerts();
      stopCache();
    };
  }, [userId]);

  const items = state.db.notifications.filter(
    (n) => n.userId === userId && (state.notificationPreferences[n.category] ?? true)
  );

  const saveRead = async (matches: (n: Notification) => boolean, send: () => Promise<unknown>) => {
    const changed = new Set(
      useDemoStore
        .getState()
        .db.notifications.filter((n) => !n.read && matches(n))
        .map((n) => n.id)
    );
    if (changed.size === 0) return;
    const setRead = (read: boolean) =>
      storeNotifications((list) => list.map((n) => (changed.has(n.id) ? { ...n, read } : n)));
    setRead(true);
    if (siteConfig.demoMode) return;
    try {
      await send();
    } catch {
      setRead(false);
      toast.error("Could not save. Please try again.");
    }
  };

  return {
    items,
    loading: loading && items.length === 0,
    failed,
    markRead: (id: string) =>
      saveRead((n) => n.id === id, () => liveNotificationsApi.markRead(id)),
    markAllRead: () =>
      saveRead((n) => n.userId === userId, () => liveNotificationsApi.markAllRead()),
  };
}
