import { DEFAULT_PERMISSION_MATRIX } from "@/lib/permissions/permission-matrix";
import type { PlatformDemoSettings } from "@/lib/types/live-database";
import { useDemoStore } from "@/lib/store/demo-store";
import { simulateLatency } from "./service-utils";
import type { PermissionMatrix, RoleKey, User } from "@/types";

function assertRoleAuthority(
  actorRole: RoleKey,
  targetRole: RoleKey,
  nextRole?: RoleKey
) {
  if (actorRole !== "super_admin") {
    if (targetRole === "super_admin" || nextRole === "super_admin") {
      throw new Error(
        "Authority restriction: Administrators cannot create, assign, or modify Super Administrator accounts."
      );
    }
  }
}

export const adminService = {
  async toggleUserStatus(
    targetUserId: string,
    nextStatus: "active" | "deactivated",
    actorId: string,
    actorRole: RoleKey
  ): Promise<void> {
    await simulateLatency();
    const db = useDemoStore.getState().db;
    const target = db.users.find((u) => u.id === targetUserId);
    if (!target) throw new Error("User not found.");

    assertRoleAuthority(actorRole, target.role);

    if (target.role === "super_admin" && nextStatus === "deactivated") {
      const activeSuperAdmins = db.users.filter(
        (u) => u.role === "super_admin" && u.status === "active"
      );
      if (activeSuperAdmins.length <= 1) {
        throw new Error(
          "Protection rule: The last active Super Administrator cannot be deactivated."
        );
      }
    }

    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === targetUserId ? { ...u, status: nextStatus } : u
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: nextStatus === "active" ? "approve" : "edit",
          module: "users",
          timestamp: nowIso,
          description: `${nextStatus === "active" ? "Activated" : "Deactivated"} user ${target.firstName} ${target.lastName} (${target.role})`,
          status: "success" as const,
        },
        ...prev.auditLogs,
      ],
    }));
  },

  async updateUserProfileAndRole(
    input: {
      targetUserId: string;
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      country: string;
      role: RoleKey;
      assignedProgramIds?: string[];
    },
    actorId: string,
    actorRole: RoleKey
  ): Promise<User> {
    await simulateLatency();
    const db = useDemoStore.getState().db;
    const target = db.users.find((u) => u.id === input.targetUserId);
    if (!target) throw new Error("User not found.");

    assertRoleAuthority(actorRole, target.role, input.role);

    if (
      target.role === "super_admin" &&
      input.role !== "super_admin" &&
      db.users.filter(
        (u) => u.role === "super_admin" && u.status === "active"
      ).length <= 1
    ) {
      throw new Error(
        "Protection rule: The last active Super Administrator role cannot be revoked."
      );
    }

    let updated: User | null = null;
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.id !== input.targetUserId) return u;
        updated = {
          ...u,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone?.trim() || undefined,
          country: input.country.trim(),
          role: input.role,
          assignedProgramIds: input.assignedProgramIds,
        };
        return updated;
      }),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "users",
          timestamp: nowIso,
          description: `Updated user ${input.firstName} ${input.lastName} (role: ${input.role})`,
          status: "success" as const,
        },
        ...prev.auditLogs,
      ],
    }));

    if (!updated) throw new Error("Failed to update user.");
    return updated;
  },

  async inviteUser(
    input: {
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      country: string;
      role: RoleKey;
      assignedProgramIds?: string[];
    },
    actorId: string,
    actorRole: RoleKey
  ): Promise<User> {
    await simulateLatency();
    assertRoleAuthority(actorRole, input.role, input.role);

    const db = useDemoStore.getState().db;
    const normalizedEmail = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error("A user with this email already exists in demo store.");
    }

    const nowIso = new Date().toISOString();
    const created: User = {
      id: `usr_${Date.now()}`,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || undefined,
      country: input.country.trim() || "Rwanda",
      role: input.role,
      status: "pending_verification",
      assignedProgramIds: input.assignedProgramIds,
      createdAt: nowIso,
      isDemo: true,
    };

    useDemoStore.getState().updateDb((prev) => ({
      ...prev,
      users: [created, ...prev.users],
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "create",
          module: "users",
          timestamp: nowIso,
          description: `Invited demo staff user ${created.firstName} ${created.lastName} as ${created.role} (simulated email)`,
          status: "success" as const,
        },
        ...prev.auditLogs,
      ],
    }));

    return created;
  },

  async resendVerificationSimulated(
    targetUserId: string,
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    const target = useDemoStore
      .getState()
      .db.users.find((u) => u.id === targetUserId);
    if (!target) throw new Error("User not found.");

    useDemoStore.getState().updateDb((prev) => ({
      ...prev,
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "users",
          timestamp: new Date().toISOString(),
          description: `Simulated verification resend for ${target.email} (no email sent)`,
          status: "success" as const,
        },
        ...prev.auditLogs,
      ],
    }));
  },

  async toggleMentorCohortAssignment(input: {
    cohortId: string;
    mentorId: string;
    assign: boolean;
    actorId: string;
  }): Promise<void> {
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      cohorts: db.cohorts.map((c) => {
        if (c.id !== input.cohortId) return c;
        const nextMentors = input.assign
          ? Array.from(new Set([...c.mentorIds, input.mentorId]))
          : c.mentorIds.filter((id) => id !== input.mentorId);
        return { ...c, mentorIds: nextMentors };
      }),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: input.actorId,
          action: "edit",
          module: "staff",
          timestamp: new Date().toISOString(),
          description: `${input.assign ? "Assigned" : "Unassigned"} mentor ${input.mentorId} ${input.assign ? "to" : "from"} cohort ${input.cohortId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async updatePlatformSettings(
    patch: Partial<PlatformDemoSettings>,
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      platformSettings: {
        ...db.platformSettings,
        ...patch,
      },
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "settings",
          timestamp: new Date().toISOString(),
          description: "Updated demonstration platform settings",
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async updatePermissionMatrix(
    matrix: PermissionMatrix,
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      permissionMatrix: matrix,
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "roles",
          timestamp: new Date().toISOString(),
          description: "Updated role permission matrix (demo)",
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async resetPermissionMatrix(actorId: string): Promise<void> {
    await this.updatePermissionMatrix(DEFAULT_PERMISSION_MATRIX, actorId);
  },
};
