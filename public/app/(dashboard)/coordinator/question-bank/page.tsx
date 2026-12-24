import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { QuestionBankView } from "@/features/coordinators/QuestionBankView";

export default function QuestionBankPage() {
  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Question Bank">
        <QuestionBankView />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
