import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StaffQuestionsView } from "@/features/community/StaffQuestionsView";

export default function QuestionsPage() {
  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Questions & Reviews">
        <StaffQuestionsView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
