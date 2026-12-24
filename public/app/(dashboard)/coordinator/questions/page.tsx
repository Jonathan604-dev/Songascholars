import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StaffQuestionsView } from "@/features/community/StaffQuestionsView";

export default function QuestionsPage() {
  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Questions & Reviews">
        <StaffQuestionsView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
