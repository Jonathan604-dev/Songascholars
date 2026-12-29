import { AuditLogOversightView } from "@/features/oversight/AuditLogOversightView";

export default function SuperAdminAuditPage() {
  return <AuditLogOversightView role="super_admin" pageTitle="Activity history" />;
}
