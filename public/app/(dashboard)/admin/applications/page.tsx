import { ApplicationsOversightView } from "@/features/oversight/ApplicationsOversightView";

export default function AdminApplicationsPage() {
  return (
    <ApplicationsOversightView
      role="admin"
      detailBasePath="/admin/applications"
    />
  );
}
