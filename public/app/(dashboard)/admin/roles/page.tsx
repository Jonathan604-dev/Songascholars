"use client";

import * as React from "react";
import Link from "next/link";
import { Shield } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { ALL_PERMISSION_MODULES } from "@/lib/permissions/permission-matrix";
import { useDemoStore } from "@/lib/store/demo-store";
import type { RoleKey } from "@/types";

export default function AdminRolesPage() {
  const state = useDemoStore();
  const matrix = state.db.permissionMatrix;
  const users = state.db.users;

  const roleKeys = Object.keys(ROLES_CONFIG) as RoleKey[];

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Role Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#14265B]/20 bg-[#E6EAF4]/60 p-4 text-xs text-[#14265B]">
            <div className="flex items-start gap-2.5">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#14265B]" />
              <div>
                <p className="font-bold">Read-Only Permission Matrix View</p>
                <p className="mt-0.5">
                  Administrators can review module scopes across roles and
                  assign roles up to Administrator inside User Management.{" "}
                  <strong>
                    Super Administrator permissions and assignments cannot be
                    edited here.
                  </strong>
                </p>
              </div>
            </div>
            <SecondaryButton asChild size="sm">
              <Link href="/admin/users">Manage User Role Assignments</Link>
            </SecondaryButton>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {roleKeys.map((rk) => {
              const def = ROLES_CONFIG[rk];
              const rules = matrix[rk] ?? {};
              const userCount = users.filter((u) => u.role === rk).length;
              const modules = ALL_PERMISSION_MODULES.filter((m) => rules[m]);
              return (
                <Card key={rk}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{def.label}</CardTitle>
                      <Badge
                        variant={rk === "super_admin" ? "danger" : "neutral"}
                      >
                        {userCount} user{userCount === 1 ? "" : "s"}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#64748B]">{def.description}</p>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p className="font-semibold text-[#14265B]">
                      Granted Modules ({modules.length}):
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {modules.map((mod) => (
                        <Badge key={mod} variant="info" className="text-[10px]">
                          {mod} ({rules[mod]?.scope})
                        </Badge>
                      ))}
                    </div>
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
