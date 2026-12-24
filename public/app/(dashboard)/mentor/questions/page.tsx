import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StaffQuestionsView } from "@/features/community/StaffQuestionsView";

export default function QuestionsPage() {
  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Questions & Reviews">
        <StaffQuestionsView canHideReviews={false} />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
