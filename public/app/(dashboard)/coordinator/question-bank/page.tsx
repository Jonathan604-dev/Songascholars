import { QuestionBankView } from "@/features/coordinators/QuestionBankView";
import { StaffPage } from "@/features/coordinators/staff-portal";

export default function QuestionBankPage() {
  return (
    <StaffPage title="Question Bank">
        <QuestionBankView />
      </StaffPage>
  );
}
