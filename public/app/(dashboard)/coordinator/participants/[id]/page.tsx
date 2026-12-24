"use client";

import { useParams } from "next/navigation";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StudentProfileView } from "@/features/coordinators/StudentProfileView";

export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Student Profile">
        <StudentProfileView key={id} studentId={id} />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
