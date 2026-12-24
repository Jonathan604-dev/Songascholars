import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { FallingBehindView } from "@/features/coordinators/FallingBehindView";

export default function FallingBehindPage() {
  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Falling Behind">
        <FallingBehindView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
