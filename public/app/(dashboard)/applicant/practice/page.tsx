import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StudentPracticeView } from "@/features/ai-practice/StudentPracticeView";

export default function PracticePage() {
  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Practice">
        <StudentPracticeView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
