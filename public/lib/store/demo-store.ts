"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type {
  AuthSession,
  PermissionMatrix,
  RoleKey,
  User,
} from "@/types";
import {
  createEmptyLiveDatabase,
  type DemoDatabase,
} from "@/lib/types/live-database";
import { siteConfig } from "@/lib/config/site.config";

export const DEMO_STORAGE_KEY = siteConfig.demoMode
  ? "songa-demo-v1"
  : "songa-live-v1";
export const SESSION_STORAGE_KEY = "songa-demo-session";
export const SESSION_ROLE_COOKIE = "songa_demo_role";

// In live mode, purge any legacy demo-data localStorage blob so zero demo data ever reappears
if (typeof window !== "undefined" && !siteConfig.demoMode) {
  try {
    window.localStorage.removeItem("songa-demo-v1");
  } catch {
    // Ignore restricted storage errors
  }
}

/**
 * Coalesces heavy full-DB localStorage writes so clicks, navigation, and form
 * typing run immediately in RAM without main-thread JSON serialization stutter.
 */
function createDebouncedBrowserStorage(): StateStorage {
  const pendingWrites = new Map<string, string>();
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const flushNow = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (typeof window === "undefined") return;
    pendingWrites.forEach((value, key) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Ignore quota/private-mode storage errors
      }
    });
    pendingWrites.clear();
  };

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", flushNow);
    window.addEventListener("beforeunload", flushNow);
  }

  return {
    getItem: (name) => {
      if (pendingWrites.has(name)) return pendingWrites.get(name) ?? null;
      if (typeof window === "undefined") return null;
      try {
        return window.localStorage.getItem(name);
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      pendingWrites.set(name, value);
      if (typeof window === "undefined") return;
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = setTimeout(flushNow, 250);
    },
    removeItem: (name) => {
      pendingWrites.delete(name);
      if (typeof window === "undefined") return;
      try {
        window.localStorage.removeItem(name);
      } catch {
        // Ignore storage errors
      }
    },
  };
}

const demoStateStorage = createDebouncedBrowserStorage();

export interface DemoStoreState {
  db: DemoDatabase;
  hasSeeded: boolean;
  session: AuthSession | null;
  sidebarCollapsed: boolean;
  /** The department an administrator is looking at. Null shows all of them. */
  departmentId: string | null;
  /** Whose courses and classes have finished loading. Until then "nothing" may mean "not yet". */
  workspaceUserId: string | null;
  demoBannerDismissed: boolean;
  simulateError: boolean;
  simulateSlowNetwork: boolean;
  compactTables: boolean;
  reducedMotionPreference: boolean;
  roleSwitcherOpen: boolean;
  notificationPreferences: Record<
    "Application" | "Training" | "Event" | "System" | "Message" | "Finance",
    boolean
  >;
  failedLoginAttempts: number;
  loginLockedUntil: number | null;

  // Actions
  resetDemoData: () => void;
  importDatabase: (nextDb: DemoDatabase) => void;
  setSession: (session: AuthSession | null, rememberMe?: boolean) => void;
  hydrateSession: () => void;
  switchDemoRole: (role: RoleKey, userId?: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setDepartmentId: (programId: string | null) => void;
  dismissDemoBanner: () => void;
  setSimulateError: (enabled: boolean) => void;
  setSimulateSlowNetwork: (enabled: boolean) => void;
  setCompactTables: (compact: boolean) => void;
  setReducedMotionPreference: (reduced: boolean) => void;
  setRoleSwitcherOpen: (open: boolean) => void;
  setNotificationPreference: (
    category: "Application" | "Training" | "Event" | "System" | "Message" | "Finance",
    enabled: boolean
  ) => void;
  recordFailedLogin: () => void;
  resetLoginLockout: () => void;
  updateDb: (updater: (prev: DemoDatabase) => DemoDatabase) => void;
  updatePermissionMatrix: (matrix: PermissionMatrix) => void;
}

function writeSessionToBrowser(session: AuthSession | null, rememberMe = true) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    if (!session) {
      document.cookie = `${SESSION_ROLE_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
      return;
    }
    const payload = JSON.stringify({
      userId: session.userId,
      role: session.role,
      expiresAt: session.expiresAt,
    });
    if (rememberMe) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, payload);
      document.cookie = `${SESSION_ROLE_COOKIE}=${encodeURIComponent(
        session.role
      )}; path=/; max-age=${30 * 86400}; SameSite=Lax`;
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, payload);
      document.cookie = `${SESSION_ROLE_COOKIE}=${encodeURIComponent(
        session.role
      )}; path=/; SameSite=Lax`;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function readSessionFromBrowser(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(SESSION_STORAGE_KEY) ??
      window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.userId || !parsed?.role || !parsed?.expiresAt) return null;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      writeSessionToBrowser(null);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const useDemoStore = create<DemoStoreState>()(
  persist(
    (set, get) => ({
      db: createEmptyLiveDatabase(),
      hasSeeded: true,
      session: null,
      sidebarCollapsed: false,
      departmentId: null,
      workspaceUserId: null,
      demoBannerDismissed: false,
      simulateError: false,
      simulateSlowNetwork: false,
      compactTables: false,
      reducedMotionPreference: false,
      roleSwitcherOpen: false,
      notificationPreferences: {
        Application: true,
        Training: true,
        Event: true,
        System: true,
        Message: true,
        Finance: true,
      },
      failedLoginAttempts: 0,
      loginLockedUntil: null,

      resetDemoData: () => {
        const freshDb = createEmptyLiveDatabase();
        writeSessionToBrowser(null);
        set({
          db: freshDb,
          hasSeeded: true,
          session: null,
          demoBannerDismissed: false,
          failedLoginAttempts: 0,
          loginLockedUntil: null,
        });
      },

      importDatabase: (nextDb) => {
        set({ db: nextDb, hasSeeded: true });
      },

      setSession: (session, rememberMe = true) => {
        writeSessionToBrowser(session, rememberMe);
        set({ session });
      },

      hydrateSession: () => {
        const stored = readSessionFromBrowser();
        if (stored) {
          set({ session: stored });
        }
      },

      switchDemoRole: (role, explicitUserId) => {
        const users = get().db.users;
        const target = explicitUserId
          ? users.find((u) => u.id === explicitUserId)
          : users.find((u) => u.role === role && u.email.endsWith("@demo.songa.test"));
        const fallback = users.find((u) => u.role === role);
        const user = target ?? fallback;
        if (!user) return;
        const expiresAt = new Date(
          Date.now() + get().db.platformSettings.sessionLengthDays * 86400000
        ).toISOString();
        const nextSession: AuthSession = {
          userId: user.id,
          role: user.role,
          expiresAt,
          rememberMe: true,
        };
        writeSessionToBrowser(nextSession, true);
        set({ session: nextSession });
      },

      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setDepartmentId: (departmentId) => set({ departmentId }),
      dismissDemoBanner: () => set({ demoBannerDismissed: true }),
      setSimulateError: (enabled) => set({ simulateError: enabled }),
      setSimulateSlowNetwork: (enabled) => set({ simulateSlowNetwork: enabled }),
      setCompactTables: (compact) => set({ compactTables: compact }),
      setReducedMotionPreference: (reduced) =>
        set({ reducedMotionPreference: reduced }),
      setRoleSwitcherOpen: (open) => set({ roleSwitcherOpen: open }),
      setNotificationPreference: (category, enabled) =>
        set((state) => ({
          notificationPreferences: {
            ...state.notificationPreferences,
            [category]: enabled,
          },
        })),

      recordFailedLogin: () => {
        const attempts = get().failedLoginAttempts + 1;
        const maxAttempts = get().db.platformSettings.lockoutAttempts || 5;
        const lockedUntil =
          attempts >= maxAttempts ? Date.now() + 30_000 : get().loginLockedUntil;
        set({ failedLoginAttempts: attempts, loginLockedUntil: lockedUntil });
      },

      resetLoginLockout: () =>
        set({ failedLoginAttempts: 0, loginLockedUntil: null }),

      updateDb: (updater) => set((state) => ({ db: updater(state.db) })),

      updatePermissionMatrix: (matrix) =>
        set((state) => ({
          db: {
            ...state.db,
            permissionMatrix: matrix,
          },
        })),
    }),
    {
      name: DEMO_STORAGE_KEY,
      storage: createJSONStorage(() => demoStateStorage),
      // Never persist passwords or active session credentials inside songa-demo-v1
      partialize: (state) => ({
        db: {
          ...state.db,
          users: state.db.users.map((u) => {
            if (u.passwordHash === undefined) return u;
            const rest = { ...u };
            delete rest.passwordHash;
            return rest;
          }),
        },
        hasSeeded: state.hasSeeded,
        sidebarCollapsed: state.sidebarCollapsed,
        departmentId: state.departmentId,
        compactTables: state.compactTables,
        reducedMotionPreference: state.reducedMotionPreference,
        notificationPreferences: state.notificationPreferences,
      }),
    }
  )
);

export function getActiveDemoUser(state: DemoStoreState): User | null {
  if (!state.session) return null;
  return state.db.users.find((u) => u.id === state.session?.userId) ?? null;
}
