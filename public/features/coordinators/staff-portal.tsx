"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getCoordinatorPortalBaseRoute, ROLES_CONFIG } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

/**
 * Coordinators and administrators use the same course pages. Coordinators see their own
 * programs, administrators see every program, and each stays in their own menu.
 */
export function useStaffPortal() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const signedInRole = state.session?.role;
  const role =
    signedInRole === "admin" || signedInRole === "super_admin" ? signedInRole : "coordinator";
  const isAdmin = role !== "coordinator";
  const base: string = isAdmin
    ? ROLES_CONFIG[role].baseRoute
    : getCoordinatorPortalBaseRoute(user, state.db.programs);
  return { role, isAdmin, base } as const;
}

/** The programs, classes and students this person may work with. */
export function useStaffScope() {
  const state = useDemoStore();
  const { isAdmin } = useStaffPortal();
  const userId = getActiveDemoUser(state)?.id;
  return React.useMemo(
    () => getCoordinatorScope(state.db, userId, isAdmin),
    [state.db, userId, isAdmin]
  );
}

export function StaffPage({ title, children }: { title: string; children: React.ReactNode }) {
  const { role } = useStaffPortal();
  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle={title}>
        {children}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
