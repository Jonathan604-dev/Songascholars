"use client";

import * as React from "react";
import { UserCog } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { adminService, operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { User } from "@/types";

const STAFF_ROLES = [
  "manager",
  "coordinator",
  "mentor",
  "content_editor",
  "finance",
  "admin",
];

export default function AdminStaffPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { users, programs, cohorts } = state.db;

  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string[]>([]);
  const [assignTarget, setAssignTarget] = React.useState<User | null>(null);

  const staffUsers = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => STAFF_ROLES.includes(u.role))
      .filter((u) => (roleFilter.length > 0 ? roleFilter.includes(u.role) : true))
      .filter((u) => {
        if (!q) return true;
        return (
          `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          ROLES_CONFIG[u.role].label.toLowerCase().includes(q)
        );
      });
  }, [query, roleFilter, users]);

  const handleToggleProgram = async (
    staffId: string,
    programId: string,
    assign: boolean
  ) => {
    if (!actor) return;
    try {
      await operationsService.toggleCoordinatorProgram({
        programId,
        coordinatorId: staffId,
        assign,
        actorId: actor.id,
      });
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success("Program assignment updated.");
  };

  const handleToggleCohort = async (
    staffId: string,
    cohortId: string,
    assign: boolean
  ) => {
    if (!actor) return;
    try {
      await adminService.toggleMentorCohortAssignment({
        cohortId,
        mentorId: staffId,
        assign,
        actorId: actor.id,
      });
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success("Cohort assignment updated.");
  };

  const liveAssignUser = assignTarget
    ? users.find((u) => u.id === assignTarget.id) ?? assignTarget
    : null;

  const columns: ColumnDef<User>[] = [
    {
      id: "name",
      header: "Staff Member",
      accessorFn: (u) => `${u.firstName} ${u.lastName}`,
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">
            {row.original.firstName} {row.original.lastName}
          </p>
          <p className="text-xs text-[#64748B]">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: "role",
      header: "Role",
      cell: ({ row }) => (
        <Badge variant="info">{ROLES_CONFIG[row.original.role].label}</Badge>
      ),
    },
    {
      id: "programs",
      header: "Assigned Programs / Cohorts",
      cell: ({ row }) => {
        const u = row.original;
        const assignedProgs = programs.filter(
          (p) =>
            p.coordinatorIds.includes(u.id) ||
            (u.assignedProgramIds ?? []).includes(p.id)
        );
        const assignedCohorts = cohorts.filter((c) =>
          c.mentorIds.includes(u.id)
        );
        return (
          <div className="flex flex-wrap gap-1">
            {assignedProgs.map((p) => (
              <Badge key={p.id} variant="neutral" className="text-[10px]">
                {p.shortName}
              </Badge>
            ))}
            {assignedCohorts.map((c) => (
              <Badge key={c.id} variant="orange" className="text-[10px]">
                {c.name}
              </Badge>
            ))}
            {assignedProgs.length === 0 && assignedCohorts.length === 0 && (
              <span className="text-xs text-[#64748B]">Foundation-wide</span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Assignments",
      cell: ({ row }) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setAssignTarget(row.original)}
        >
          <UserCog className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Assign Scope
        </Button>
      ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Staff Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search staff name, email, role..."
            />
            <FilterDropdown
              label="Role"
              options={STAFF_ROLES.map((rk) => ({
                value: rk,
                label: ROLES_CONFIG[rk as keyof typeof ROLES_CONFIG].label,
              }))}
              selected={roleFilter}
              onChange={setRoleFilter}
            />
          </div>

          <DataTable enableSearch={false}
            data={staffUsers}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No staff members match"
            emptyDescription="Clear filters to inspect all program, communications, finance, and admin staff."
          />

          <Dialog
            open={Boolean(liveAssignUser)}
            onOpenChange={(next) => !next && setAssignTarget(null)}
          >
            <DialogContent className="max-w-lg">
              {liveAssignUser && (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      Assign Programs & Cohorts — {liveAssignUser.firstName}{" "}
                      {liveAssignUser.lastName}
                    </DialogTitle>
                    <DialogDescription>
                      Role: {ROLES_CONFIG[liveAssignUser.role].label}. Changes
                      update coordinator and mentor dashboards immediately.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-4">
                    <div className="space-y-2 rounded-[10px] border border-[#E5E7EB] p-3.5">
                      <p className="text-xs font-bold text-[#14265B]">
                        Programs
                      </p>
                      {programs.map((prog) => {
                        const checked =
                          prog.coordinatorIds.includes(liveAssignUser.id) ||
                          (liveAssignUser.assignedProgramIds ?? []).includes(
                            prog.id
                          );
                        return (
                          <label
                            key={prog.id}
                            className="flex items-center gap-2.5 text-sm text-[#1E293B]"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                handleToggleProgram(
                                  liveAssignUser.id,
                                  prog.id,
                                  Boolean(v)
                                )
                              }
                            />
                            <span>{prog.name}</span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="space-y-2 rounded-[10px] border border-[#E5E7EB] p-3.5">
                      <p className="text-xs font-bold text-[#14265B]">
                        Training Cohorts
                      </p>
                      {cohorts.map((coh) => {
                        const checked = coh.mentorIds.includes(
                          liveAssignUser.id
                        );
                        return (
                          <label
                            key={coh.id}
                            className="flex items-center gap-2.5 text-sm text-[#1E293B]"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                handleToggleCohort(
                                  liveAssignUser.id,
                                  coh.id,
                                  Boolean(v)
                                )
                              }
                            />
                            <span>{coh.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
