"use client";

import * as React from "react";
import { Eye } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { auditService, operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge } from "@/lib/utils/formatters";
import type { Certificate } from "@/types";

interface ManagerParticipantRow {
  id: string;
  fullName: string;
  program: string;
  cohort: string;
  status: string;
  progressPct: number;
  isMinor: boolean;
  phone?: string;
  dob?: string;
}

export default function ManagerParticipantsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [revealedIds, setRevealedIds] = React.useState<Set<string>>(
    () => new Set()
  );

  const participantRows: ManagerParticipantRow[] = React.useMemo(() => {
    return scope.participants.map((u) => {
      const enr = scope.enrollments.find((e) => e.participantId === u.id);
      const cohort = scope.cohorts.find((c) => c.id === enr?.cohortId);
      const act = scope.activities.find((a) => a.id === cohort?.activityId);
      const prog = scope.programs.find((p) => p.id === act?.programId);
      const age = calculateAge(u.dateOfBirth);
      return {
        id: u.id,
        fullName: `${u.firstName} ${u.lastName}`,
        program: prog?.shortName ?? "Songa",
        cohort: cohort?.name ?? "Cohort",
        status: enr?.status ?? "active",
        progressPct: enr?.progressPercent ?? 0,
        isMinor: age !== null && age < 18,
        phone: u.phone,
        dob: u.dateOfBirth,
      };
    });
  }, [scope]);

  const participantCols: ColumnDef<ManagerParticipantRow, unknown>[] = [
    {
      accessorKey: "fullName",
      header: "Participant",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-[#14265B]">
            {row.original.fullName}
          </span>
          {row.original.isMinor && (
            <Badge variant="warning" className="text-[10px]">
              Minor
            </Badge>
          )}
        </div>
      ),
    },
    { accessorKey: "program", header: "Program" },
    { accessorKey: "cohort", header: "Cohort" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "progressPct",
      header: "Progress",
      cell: ({ row }) => `${row.original.progressPct}%`,
    },
    {
      id: "minorContact",
      header: "Contact",
      cell: ({ row }) => {
        const r = row.original;
        if (!r.isMinor) return <span className="text-xs">{r.phone ?? "—"}</span>;
        if (revealedIds.has(r.id)) {
          return (
            <span className="text-xs">
              {r.phone ?? "—"} · DOB: {r.dob ?? "not given"}
            </span>
          );
        }
        return (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={async () => {
              if (!user) return;
              try {
                await auditService.recordMinorReveal({
                  userId: user.id,
                  target: { participantId: r.id },
                  description: `Manager revealed minor DOB/phone for ${r.fullName}`,
                });
                setRevealedIds((prev) => new Set(prev).add(r.id));
                toast.info("Details shown. This view has been recorded.");
              } catch (err) {
                toast.error(err instanceof Error && err.message ? err.message : "Could not record this access, so the details stay hidden. Please try again.");
              }
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Reveal (Audited)</span>
          </Button>
        );
      },
    },
  ];

  const certCols: ColumnDef<Certificate, unknown>[] = [
    { accessorKey: "title", header: "Certificate" },
    {
      id: "participant",
      header: "Participant",
      accessorFn: (c) => {
        const p = state.db.users.find((u) => u.id === c.participantId);
        return p ? `${p.firstName} ${p.lastName}` : c.participantId;
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Participants & Certificates">
        <Tabs defaultValue="participants">
          <TabsList>
            <TabsTrigger value="participants">
              Participants ({participantRows.length})
            </TabsTrigger>
            <TabsTrigger value="certificates">
              Certificates Approval ({scope.certificates.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="participants">
            <DataTable
              data={participantRows}
              columns={participantCols}
              compact={state.compactTables}
              searchPlaceholder="Search participants..."
              csvExport={{
                moduleName: "manager-participants",
                columns: [
                  { header: "Participant", accessor: (r) => r.fullName },
                  { header: "Program", accessor: (r) => r.program },
                  { header: "Cohort", accessor: (r) => r.cohort },
                  { header: "Status", accessor: (r) => r.status },
                  { header: "Progress %", accessor: (r) => r.progressPct },
                ],
              }}
            />
          </TabsContent>

          <TabsContent value="certificates">
            <DataTable
              data={scope.certificates}
              columns={certCols}
              compact={state.compactTables}
              rowActions={(cert) =>
                cert.status !== "issued" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      if (!user) return;
                      const next =
                        cert.status === "pending" ? "approved" : "issued";
                      try {
                        await operationsService.updateCertificateStatus(
                          cert.id,
                          next,
                          user.id
                        );
                      } catch (err) {
                        toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
                        return;
                      }
                      toast.success(`certificate marked ${next}.`);
                    }}
                  >
                    {cert.status === "pending" ? "Approve" : "Mark Issued"}
                  </Button>
                ) : null
              }
            />
          </TabsContent>
        </Tabs>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
