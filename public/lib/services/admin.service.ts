import { DEFAULT_PERMISSION_MATRIX } from "@/lib/permissions/permission-matrix";
import type { PlatformDemoSettings } from "@/lib/types/live-database";
import { useDemoStore } from "@/lib/store/demo-store";
import { liveStaffApi } from "@/lib/api/staff-api";
import { refreshAfterStaffWrite } from "@/lib/api/staff-sync";
import {
  normalizeStaffUser,
  permissionMatrixToEntries,
} from "@/lib/api/staff-normalizers";
import type { Row } from "@/lib/api/public-normalizers";
import { IS_LIVE, compact, isUuid } from "./live-helpers";

function randomPassword(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const base = Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("");
  return `${base.slice(0, 20)}A!9`;
}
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
    if (IS_LIVE) {
      void actorId;
      void actorRole;
      await liveStaffApi.updateUser(targetUserId, { status: nextStatus });
      await refreshAfterStaffWrite();
      return;
    }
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
    if (IS_LIVE) {
      void actorId;
      assertRoleAuthority(
        actorRole,
        useDemoStore.getState().db.users.find((u) => u.id === input.targetUserId)?.role ?? input.role,
        input.role
      );
      const res = await liveStaffApi.updateUser(
        input.targetUserId,
        compact({
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.trim(),
          phone: input.phone?.trim() || undefined,
          country: input.country.trim() || undefined,
          role: input.role,
          assignedProgramIds: input.assignedProgramIds?.filter((id) => isUuid(id)),
        })
      );
      await refreshAfterStaffWrite();
      return normalizeStaffUser({ ...input, id: input.targetUserId, ...(res as Row) });
    }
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
  ): Promise<User & { emailSent?: boolean }> {
    if (IS_LIVE) {
      void actorId;
      assertRoleAuthority(actorRole, input.role, input.role);
      // The account gets a random password; the welcome email has a link to choose one.
      const res = await liveStaffApi.createUser(
        compact({
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.trim(),
          password: randomPassword(),
          role: input.role,
          phone: input.phone?.trim() && input.phone.trim().length >= 7 ? input.phone.trim() : undefined,
          country: input.country?.trim() || undefined,
          assignedProgramIds: input.assignedProgramIds?.filter((id) => isUuid(id)),
        })
      );
      await refreshAfterStaffWrite();
      const row = ((res as Row).user ?? res) as Row;
      return {
        ...normalizeStaffUser({ ...input, status: "active", ...row }),
        emailSent: row.emailSent === true,
      };
    }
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
    if (IS_LIVE) {
      void targetUserId;
      void actorId;
      throw new Error(
        "Resending verification emails isn't available yet. Ask the person to use \"Forgot password\" on the sign-in page."
      );
    }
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
    if (IS_LIVE) {
      await liveStaffApi.toggleMentor({
        cohortId: input.cohortId,
        mentorId: input.mentorId,
        assign: input.assign,
      });
      await refreshAfterStaffWrite();
      return;
    }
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
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.updateSettings(compact({ ...patch }));
      await refreshAfterStaffWrite();
      return;
    }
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

  /** Saves only the given roles and parts; everything else stays as it is. */
  async updatePermissionMatrix(
    changes: Partial<PermissionMatrix>,
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.updateRoleMatrix(permissionMatrixToEntries(changes));
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      permissionMatrix: Object.fromEntries(
        Object.entries(db.permissionMatrix).map(([role, rules]) => [
          role,
          { ...rules, ...changes[role as RoleKey] },
        ])
      ) as PermissionMatrix,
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
