"use client";

import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatCard } from "@/components/dashboard/StatCard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { RoleKey } from "@/types";

export function DashboardRoleLanding({ role }: { role: RoleKey }) {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const roleDef = ROLES_CONFIG[role];

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle={`${roleDef.label} Dashboard`}>
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>
                    Welcome, {user ? `${user.firstName} ${user.lastName}` : roleDef.label}
                  </CardTitle>
                  <Badge variant="outline">Fictional demo person</Badge>
                </div>
                <p className="mt-1 text-sm text-[#64748B]">
                  {roleDef.description}
                </p>
              </div>
              <Badge variant="orange">{roleDef.programScopeLabel}</Badge>
            </CardHeader>
            <CardContent className="text-xs text-[#64748B]">
              Phase 2 authentication & route protection active. Full dashboard
              views for each role will be built in Phases 3–12.
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Programs" value={state.db.programs.length} />
            <StatCard label="Opportunities" value={state.db.opportunities.length} />
            <StatCard label="Applications" value={state.db.applications.length} />
            <StatCard label="Users (Demo)" value={state.db.users.length} />
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
