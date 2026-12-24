import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StartingTestView } from "@/features/coordinators/StartingTestView";

export default function StartingTestPage() {
  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Starting Test">
        <StartingTestView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
