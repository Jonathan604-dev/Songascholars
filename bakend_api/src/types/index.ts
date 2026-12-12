export type RoleKey =
  | "applicant"
  | "participant"
  | "mentor"
  | "coordinator"
  | "manager"
  | "content_editor"
  | "finance"
  | "admin"
  | "super_admin";

export type PermissionAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "export"
  | "manage";

export type PermissionModule =
  | "programs"
  | "opportunities"
  | "applications"
  | "participants"
  | "training"
  | "attendance"
  | "materials"
  | "assignments"
  | "assessments"
  | "certificates"
  | "events"
  | "content"
  | "media"
  | "newsletter"
  | "messages"
  | "finance"
  | "budgets"
  | "shop"
  | "reports"
  | "users"
  | "roles"
  | "staff"
  | "settings"
  | "audit";

export type PermissionScope = "own" | "assigned" | "all";

export interface AuthenticatedRequestUser {
  id: string;
  role: RoleKey;
  email: string;
  assignedProgramIds: string[];
  sessionId: string;
}
