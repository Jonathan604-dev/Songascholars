"use client";

import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ACTION_NAMES, AREA_NAMES, ROLE_NAMES, SCOPE_NAMES } from "@/lib/config/plain-words";
import { ALL_PERMISSION_MODULES } from "@/lib/permissions/permission-matrix";
import { useDemoStore } from "@/lib/store/demo-store";
import type { RoleKey } from "@/types";

const ROLE_KEYS = (Object.keys(ROLE_NAMES) as RoleKey[]).filter((r) => r !== "super_admin");

export default function AdminRolesPage() {
  const { permissionMatrix, users } = useDemoStore((s) => s.db);

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Who can do what">
        <div className="space-y-6">
          <p className="rounded-[10px] border border-[#14265B]/20 bg-[#E6EAF4]/60 p-4 text-sm text-[#14265B]">
            Open a role to see what those people can do. Only a super admin can change this. To give
            someone another role, go to People.
          </p>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {ROLE_KEYS.map((role) => {
              const rules = permissionMatrix[role] ?? {};
              const areas = ALL_PERMISSION_MODULES.filter((m) => rules[m]?.actions.length);
              const count = users.filter((u) => u.role === role).length;
              return (
                <Card key={role}>
                  <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                    <CardTitle className="text-base">{ROLE_NAMES[role]}</CardTitle>
                    <Badge variant="neutral">
                      {count} {count === 1 ? "person" : "people"}
                    </Badge>
                  </CardHeader>
                  <CardContent className="text-sm">
                    <details>
                      <summary className="cursor-pointer py-1 font-semibold text-[#14265B]">
                        What they can do
                      </summary>
                      {areas.length === 0 ? (
                        <p className="py-2 text-[#64748B]">Nothing in the staff pages.</p>
                      ) : (
                        <ul className="divide-y divide-[#E5E7EB]">
                          {areas.map((m) => (
                            <li key={m} className="py-2">
                              <p className="font-semibold text-[#14265B]">{AREA_NAMES[m]}</p>
                              <p className="text-[#475569]">
                                {rules[m]!.actions.map((a) => ACTION_NAMES[a]).join(", ")}
                                {" · "}
                                {SCOPE_NAMES[rules[m]!.scope]}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </details>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
