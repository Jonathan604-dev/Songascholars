"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getCoordinatorPortalBaseRoute, ROLES_CONFIG } from "@/lib/config/roles.config";
import { useDepartment } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

/**
 * Coordinators and administrators use the same course pages. Coordinators see their own
 * programs, administrators see the department they chose, and each stays in their own menu.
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
  const { id: departmentId } = useDepartment();
  return React.useMemo(
    () =>
      getCoordinatorScope(
        departmentId
          ? { ...state.db, programs: state.db.programs.filter((p) => p.id === departmentId) }
          : state.db,
        userId,
        isAdmin
      ),
    [state.db, userId, isAdmin, departmentId]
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
