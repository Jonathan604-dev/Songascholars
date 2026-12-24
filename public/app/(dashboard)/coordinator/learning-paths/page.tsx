import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { LearningPathsView } from "@/features/coordinators/LearningPathsView";

export default function LearningPathsPage() {
  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Learning Paths">
        <LearningPathsView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
