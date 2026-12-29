"use client";

import * as React from "react";
import { UserCog } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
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
import { ROLE_NAMES } from "@/lib/config/plain-words";
import { adminService, operationsService } from "@/lib/services";
import { DepartmentBadges, StaffWithoutDepartment } from "@/features/departments/DepartmentNotices";
import { worksInDepartment } from "@/features/departments/department-scope";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { User, RoleKey } from "@/types";

export function TeamView({ role: viewer }: { role: Extract<RoleKey, "admin" | "super_admin"> }) {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { users } = useDepartmentDb();
  const { programs, cohorts } = state.db;

  const [query, setQuery] = React.useState("");
  const [target, setTarget] = React.useState<User | null>(null);

  const staffUsers = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => u.role !== "applicant" && u.role !== "participant")
      .filter((u) => {
        if (!q) return true;
        return (
          `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          ROLE_NAMES[u.role].toLowerCase().includes(q)
        );
      });
  }, [query, users]);

  const liveUser = target
    ? state.db.users.find((u) => u.id === target.id) ?? target
    : null;

  const columns: ColumnDef<User>[] = [
    {
      id: "name",
      header: "Name",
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
        <Badge variant="info">{ROLE_NAMES[row.original.role]}</Badge>
      ),
    },
    {
      id: "department",
      header: "Department",
      cell: ({ row }) => <DepartmentBadges user={row.original} />,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        worksInDepartment(row.original.role) ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setTarget(row.original)}
        >
          <UserCog className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Choose department
        </Button>
        ) : null,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole={viewer}>
      <DashboardShell role={viewer} pageTitle="Team">
        <StaffWithoutDepartment onChoose={setTarget} />
        <div className="space-y-6">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search staff name, email, role..."
          />

          <DataTable enableSearch={false}
            data={staffUsers}
            columns={columns}
            compact={state.compactTables}
          />

          <Dialog
            open={Boolean(liveUser)}
            onOpenChange={(next) => !next && setTarget(null)}
          >
            <DialogContent className="max-w-lg">
              {liveUser && (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      Departments of {liveUser.firstName} {liveUser.lastName}
                    </DialogTitle>
                    <DialogDescription>
                      Role: {ROLE_NAMES[liveUser.role]}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="space-y-2 rounded-[10px] border border-[#E5E7EB] p-3.5">
                      <p className="text-xs font-bold text-[#14265B]">
                        Departments
                      </p>
                      {programs.map((p) => {
                        const checked =
                          p.coordinatorIds.includes(liveUser.id) ||
                          (liveUser.assignedProgramIds ?? []).includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={async (v) => {
                                if (!actor) return;
                                try {
                                  await operationsService.toggleCoordinatorProgram({
                                    programId: p.id,
                                    coordinatorId: liveUser.id,
                                    assign: Boolean(v),
                                    actorId: actor.id,
                                  });
                                } catch (err) {
                                  toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
                                  return;
                                }
                                toast.success("Saved.");
                              }}
                            />
                            <span>{p.name}</span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="space-y-2 rounded-[10px] border border-[#E5E7EB] p-3.5">
                      <p className="text-xs font-bold text-[#14265B]">
                        Classes
                      </p>
                      {cohorts.map((c) => {
                        const checked = c.mentorIds.includes(liveUser.id);
                        return (
                          <label
                            key={c.id}
                            className="flex items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={async (v) => {
                                if (!actor) return;
                                try {
                                  await adminService.toggleMentorCohortAssignment({
                                    cohortId: c.id,
                                    mentorId: liveUser.id,
                                    assign: Boolean(v),
                                    actorId: actor.id,
                                  });
                                } catch (err) {
                                  toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
                                  return;
                                }
                                toast.success("Saved.");
                              }}
                            />
                            <span>{c.name}</span>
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
