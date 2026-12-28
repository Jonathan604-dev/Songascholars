import { FallingBehindView } from "@/features/coordinators/FallingBehindView";
import { StaffPage } from "@/features/coordinators/staff-portal";

export default function FallingBehindPage() {
  return (
    <StaffPage title="Falling Behind">
        <FallingBehindView />
      </StaffPage>
  );
}
