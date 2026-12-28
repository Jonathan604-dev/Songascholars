import { LearningPathsView } from "@/features/coordinators/LearningPathsView";
import { StaffPage } from "@/features/coordinators/staff-portal";

export default function LearningPathsPage() {
  return (
    <StaffPage title="Learning Paths">
        <LearningPathsView />
      </StaffPage>
  );
}
