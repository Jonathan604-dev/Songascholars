import { StaffPage } from "@/features/coordinators/staff-portal";
import { AddStudentsView } from "@/features/oversight/AddStudentsView";

export default function AddStudentsPage() {
  return (
    <StaffPage title="Add Students">
      <AddStudentsView />
    </StaffPage>
  );
}
