"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { ALL_PERMISSION_MODULES } from "@/lib/permissions/permission-matrix";
import { adminService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type {
  PermissionAction,
  PermissionMatrix,
  PermissionScope,
  RoleKey,
} from "@/types";

const ROLE_KEYS = Object.keys(ROLES_CONFIG) as RoleKey[];
const ACTIONS: PermissionAction[] = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
  "manage",
];

export default function SuperAdminRolesPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { permissionMatrix, platformSettings } = state.db;

  const [selectedRole, setSelectedRole] = React.useState<RoleKey>("coordinator");
  const [resetOpen, setResetOpen] = React.useState(false);

  const roleRules = permissionMatrix[selectedRole] ?? {};

  const toggleAction = async (
    mod: (typeof ALL_PERMISSION_MODULES)[number],
    action: PermissionAction,
    enabled: boolean
  ) => {
    if (!actor) return;
    const current = roleRules[mod] ?? { actions: [], scope: "own" as const };
    const nextActions = enabled
      ? Array.from(new Set([...current.actions, action]))
      : current.actions.filter((a) => a !== action);

    const nextMatrix: PermissionMatrix = {
      ...permissionMatrix,
      [selectedRole]: {
        ...roleRules,
        [mod]: {
          ...current,
          actions: nextActions,
        },
      },
    };
    try {
      await adminService.updatePermissionMatrix(nextMatrix, actor.id);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success(`Updated ${selectedRole} ${mod}.${action}.`);
  };

  const changeScope = async (
    mod: (typeof ALL_PERMISSION_MODULES)[number],
    scope: PermissionScope
  ) => {
    if (!actor) return;
    const current = roleRules[mod] ?? { actions: [], scope: "own" as const };
    const nextMatrix: PermissionMatrix = {
      ...permissionMatrix,
      [selectedRole]: {
        ...roleRules,
        [mod]: { ...current, scope },
      },
    };
    try {
      await adminService.updatePermissionMatrix(nextMatrix, actor.id);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success(`Scope for ${mod} set to ${scope}.`);
  };

  const handleToggleCoordApproval = async (checked: boolean) => {
    if (!actor) return;
    try {
      await adminService.updatePlatformSettings(
        { coordinatorsCanApproveApplications: checked },
        actor.id
      );
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success(
      `Coordinators approve applications toggle: ${checked ? "ON" : "OFF"}.`
    );
  };

  const handleReset = async () => {
    if (!actor) return;
    try {
      await adminService.resetPermissionMatrix(actor.id);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success("Permission matrix reset to default rules.");
    setResetOpen(false);
  };

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Roles & Permissions Matrix">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3]/70 p-4 text-xs text-[#14265B]">
            <span>
              <strong>Instant Client Matrix:</strong> Toggling permissions
              here updates client-side role checks immediately across this
              session.
            </span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Workflow Governance Toggles
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#14265B]">
                  Coordinators may approve applications directly
                </p>
                <p className="text-xs text-[#64748B]">
                  Default OFF (Program Manager handles final decisions).
                </p>
              </div>
              <Switch
                checked={platformSettings.coordinatorsCanApproveApplications}
                onCheckedChange={handleToggleCoordApproval}
                aria-label="Coordinators may approve applications"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CardTitle>Module × Action × Scope Editor</CardTitle>
                <Select
                  value={selectedRole}
                  onValueChange={(v) => setSelectedRole(v as RoleKey)}
                >
                  <SelectTrigger className="w-52" aria-label="Select role to edit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_KEYS.map((rk) => (
                      <SelectItem key={rk} value={rk}>
                        {ROLES_CONFIG[rk].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => setResetOpen(true)}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Reset to Default
              </SecondaryButton>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                    <th className="py-2 pr-4">Module</th>
                    <th className="py-2 pr-4">Scope</th>
                    {ACTIONS.map((a) => (
                      <th key={a} className="px-2 py-2 capitalize text-center">
                        {a}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {ALL_PERMISSION_MODULES.map((mod) => {
                    const rule = roleRules[mod];
                    return (
                      <tr key={mod}>
                        <td className="py-2.5 pr-4 font-semibold capitalize text-[#14265B]">
                          {mod}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Select
                            value={rule?.scope ?? "own"}
                            onValueChange={(v) =>
                              changeScope(mod, v as PermissionScope)
                            }
                          >
                            <SelectTrigger className="h-7 w-28 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="own">own</SelectItem>
                              <SelectItem value="assigned">assigned</SelectItem>
                              <SelectItem value="all">all</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        {ACTIONS.map((act) => (
                          <td key={act} className="px-2 py-2.5 text-center">
                            <Checkbox
                              aria-label={`${selectedRole} ${mod} ${act}`}
                              checked={Boolean(rule?.actions.includes(act))}
                              onCheckedChange={(v) =>
                                toggleAction(mod, act, Boolean(v))
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <ConfirmationDialog
            open={resetOpen}
            onOpenChange={setResetOpen}
            title="Reset Permission Matrix to Defaults"
            description="Restore all 9 roles to the default Songa Scholars Foundation permission matrix?"
            confirmLabel="Reset Matrix"
            variant="destructive"
            onConfirm={handleReset}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
