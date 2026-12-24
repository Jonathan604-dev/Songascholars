import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StaffAiPracticeView } from "@/features/ai-practice/StaffAiPracticeView";

export default function AiPracticePage() {
  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="AI Practice">
        <StaffAiPracticeView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
