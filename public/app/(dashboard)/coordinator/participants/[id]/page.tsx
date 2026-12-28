"use client";

import { useParams } from "next/navigation";
import { StudentProfileView } from "@/features/coordinators/StudentProfileView";
import { StaffPage } from "@/features/coordinators/staff-portal";

export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <StaffPage title="Student Profile">
        <StudentProfileView key={id} studentId={id} />
      </StaffPage>
  );
}
