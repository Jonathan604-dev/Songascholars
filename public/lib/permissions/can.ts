import type {
  PermissionAction,
  PermissionMatrix,
  PermissionModule,
  RoleKey,
  User,
} from "@/types";
import { DEFAULT_PERMISSION_MATRIX } from "./permission-matrix";

export type PermissionString = `${PermissionModule}:${PermissionAction}`;

export interface PermissionRecordContext {
  ownerId?: string;
  applicantId?: string;
  participantId?: string;
  programId?: string;
  targetRole?: RoleKey;
  targetUserId?: string;
}

export interface PermissionOptions {
  matrix?: PermissionMatrix;
  coordinatorsCanApproveApplications?: boolean;
  allUsers?: User[];
}

export function can(
  user: User | null | undefined,
  permission: PermissionString,
  record?: PermissionRecordContext,
  options?: PermissionOptions
): boolean {
  if (!user || user.status === "deactivated") return false;

  const [module, action] = permission.split(":") as [
    PermissionModule,
    PermissionAction,
  ];
  const matrix = options?.matrix ?? DEFAULT_PERMISSION_MATRIX;
  const roleRules = matrix[user.role];
  const rule = roleRules?.[module];

  // Dynamic Super Admin override: Coordinators may approve applications if enabled
  if (
    user.role === "coordinator" &&
    module === "applications" &&
    action === "approve" &&
    options?.coordinatorsCanApproveApplications
  ) {
    if (!record?.programId) return true;
    return Boolean(user.assignedProgramIds?.includes(record.programId));
  }

  if (!rule) return false;
  const hasAction =
    rule.actions.includes(action) || rule.actions.includes("manage");
  if (!hasAction) return false;

  // Admin cannot edit/assign/deactivate Super Administrators
  if (
    user.role === "admin" &&
    (module === "users" || module === "roles") &&
    record?.targetRole === "super_admin"
  ) {
    return false;
  }

  // Last active Super Admin protection on deactivate/delete
  if (
    module === "users" &&
    (action === "delete" || action === "edit") &&
    record?.targetRole === "super_admin" &&
    options?.allUsers
  ) {
    const activeSuperAdmins = options.allUsers.filter(
      (u) => u.role === "super_admin" && u.status === "active"
    );
    if (
      activeSuperAdmins.length <= 1 &&
      activeSuperAdmins[0]?.id === record.targetUserId
    ) {
      return false;
    }
  }

  if (!record || rule.scope === "all") {
    return true;
  }

  if (rule.scope === "own") {
    const owner = record.ownerId ?? record.applicantId ?? record.participantId;
    if (!owner) return true;
    return owner === user.id;
  }

  if (rule.scope === "assigned") {
    if (!record.programId) return true;
    return Boolean(user.assignedProgramIds?.includes(record.programId));
  }

  return false;
}

export function canAccessMinorSensitiveData(
  user: User | null | undefined,
  programId?: string
): boolean {
  if (!user) return false;
  if (user.role === "super_admin" || user.role === "admin" || user.role === "manager") {
    if (user.role === "manager" && programId) {
      return Boolean(user.assignedProgramIds?.includes(programId));
    }
    return true;
  }
  if (user.role === "coordinator") {
    if (!programId) return true;
    return Boolean(user.assignedProgramIds?.includes(programId));
  }
  return false;
}
