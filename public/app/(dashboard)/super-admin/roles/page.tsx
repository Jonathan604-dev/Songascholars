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
import { ACTION_NAMES, AREA_NAMES, ROLE_NAMES, SCOPE_NAMES } from "@/lib/config/plain-words";
import { ALL_PERMISSION_MODULES } from "@/lib/permissions/permission-matrix";
import { adminService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type {
  PermissionAction,
  PermissionMatrix,
  PermissionScope,
  RoleKey,
} from "@/types";

// A super admin can always do everything, so that role is not in the list.
const ROLE_KEYS = (Object.keys(ROLE_NAMES) as RoleKey[]).filter((r) => r !== "super_admin");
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

    // Only this rule is sent, so nobody else's rights can change by accident.
    const change: Partial<PermissionMatrix> = { [selectedRole]: { [mod]: { ...current, actions: nextActions, } } };
    try {
      await adminService.updatePermissionMatrix(change, actor.id);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success(`${ROLE_NAMES[selectedRole]}: ${ACTION_NAMES[action]}, ${AREA_NAMES[mod]} is now ${enabled ? "on" : "off"}.`);
  };

  const changeScope = async (
    mod: (typeof ALL_PERMISSION_MODULES)[number],
    scope: PermissionScope
  ) => {
    if (!actor) return;
    const current = roleRules[mod] ?? { actions: [], scope: "own" as const };
    // Only this rule is sent, so nobody else's rights can change by accident.
    const change: Partial<PermissionMatrix> = { [selectedRole]: { [mod]: { ...current, scope } } };
    try {
      await adminService.updatePermissionMatrix(change, actor.id);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success(`${AREA_NAMES[mod]}: ${SCOPE_NAMES[scope]}.`);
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
      checked
        ? "Coordinators can now accept students."
        : "Only managers can now accept students."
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
    toast.success("The first choices are back for every role.");
    setResetOpen(false);
  };

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Who can do what">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3]/70 p-4 text-xs text-[#14265B]">
            <span>
              Choose a kind of person, then tick what they can do. Changes are saved at once
              and work for everybody with that role. A super admin can always do everything.
            </span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Accepting students
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#14265B]">
                  Coordinators can accept students
                </p>
                <p className="text-xs text-[#64748B]">
                  When this is off, only managers can accept or refuse an application.
                </p>
              </div>
              <Switch
                checked={platformSettings.coordinatorsCanApproveApplications}
                onCheckedChange={handleToggleCoordApproval}
                aria-label="Coordinators can accept students"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CardTitle>What can they do?</CardTitle>
                <Select
                  value={selectedRole}
                  onValueChange={(v) => setSelectedRole(v as RoleKey)}
                >
                  <SelectTrigger className="w-52" aria-label="Kind of person">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_KEYS.map((rk) => (
                      <SelectItem key={rk} value={rk}>
                        {ROLE_NAMES[rk]}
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
                Put back the first choices
              </SecondaryButton>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                    <th className="py-2 pr-4">Part of the website</th>
                    <th className="py-2 pr-4">For whose things?</th>
                    {ACTIONS.map((a) => (
                      <th key={a} className="px-2 py-2 text-center">
                        {ACTION_NAMES[a]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {ALL_PERMISSION_MODULES.map((mod) => {
                    const rule = roleRules[mod];
                    return (
                      <tr key={mod}>
                        <td className="py-2.5 pr-4 font-semibold text-[#14265B]">
                          {AREA_NAMES[mod]}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Select
                            value={rule?.scope ?? "own"}
                            onValueChange={(v) =>
                              changeScope(mod, v as PermissionScope)
                            }
                          >
                            <SelectTrigger className="h-8 w-36 text-xs" aria-label={`${AREA_NAMES[mod]}: for whose things`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="own">{SCOPE_NAMES.own}</SelectItem>
                              <SelectItem value="assigned">{SCOPE_NAMES.assigned}</SelectItem>
                              <SelectItem value="all">{SCOPE_NAMES.all}</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        {ACTIONS.map((act) => (
                          <td key={act} className="px-2 py-2.5 text-center">
                            <Checkbox
                              aria-label={`${ROLE_NAMES[selectedRole]}: ${ACTION_NAMES[act]}, ${AREA_NAMES[mod]}`}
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
            title="Put back the first choices?"
            description="Every role goes back to what it could do at the start. Your own changes on this page will be lost."
            confirmLabel="Yes, put them back"
            variant="destructive"
            onConfirm={handleReset}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
