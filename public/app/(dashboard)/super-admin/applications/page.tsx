import { ApplicationsOversightView } from "@/features/oversight/ApplicationsOversightView";

export default function SuperAdminApplicationsPage() {
  return (
    <ApplicationsOversightView
      role="super_admin"
      detailBasePath="/super-admin/applications"
    />
  );
}
