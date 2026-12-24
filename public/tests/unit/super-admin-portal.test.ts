import { beforeEach, describe, expect, it } from "vitest";
import { parseAndValidateBackupJson } from "@/features/oversight/backup-schema";
import { adminService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 12 super administrator governance & backup validation", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore
      .getState()
      .switchDemoRole("super_admin", "usr_demo_super_admin");
  });

  it("protects the last active Super Administrator from deactivation or demotion", async () => {
    const superAdmin = useDemoStore
      .getState()
      .db.users.find((u) => u.role === "super_admin")!;

    await expect(
      adminService.toggleUserStatus(
        superAdmin.id,
        "deactivated",
        "usr_demo_super_admin",
        "super_admin"
      )
    ).rejects.toThrow(/last active super administrator/i);

    await expect(
      adminService.updateUserProfileAndRole(
        {
          targetUserId: superAdmin.id,
          firstName: superAdmin.firstName,
          lastName: superAdmin.lastName,
          email: superAdmin.email,
          country: superAdmin.country,
          role: "admin",
        },
        "usr_demo_super_admin",
        "super_admin"
      )
    ).rejects.toThrow(/last active super administrator/i);

    // Super Admin CAN elevate another user to super_admin
    const adminUser = useDemoStore
      .getState()
      .db.users.find((u) => u.role === "admin")!;
    await adminService.updateUserProfileAndRole(
      {
        targetUserId: adminUser.id,
        firstName: adminUser.firstName,
        lastName: adminUser.lastName,
        email: adminUser.email,
        country: adminUser.country,
        role: "super_admin",
      },
      "usr_demo_super_admin",
      "super_admin"
    );

    expect(
      useDemoStore.getState().db.users.find((u) => u.id === adminUser.id)?.role
    ).toBe("super_admin");
  });

  it("updates permission matrix live and resets back to defaults", async () => {
    const current = useDemoStore.getState().db.permissionMatrix;
    await adminService.updatePermissionMatrix(
      {
        ...current,
        coordinator: {
          ...current.coordinator,
          applications: { actions: ["view", "approve"], scope: "assigned" },
        },
      },
      "usr_demo_super_admin"
    );

    expect(
      useDemoStore.getState().db.permissionMatrix.coordinator?.applications
        ?.actions
    ).toContain("approve");

    await adminService.resetPermissionMatrix("usr_demo_super_admin");
    expect(
      useDemoStore.getState().db.permissionMatrix.coordinator?.applications
        ?.actions
    ).not.toContain("approve");
  });

  it("validates exported JSON backups with Zod and rejects malformed imports", () => {
    const badJson = parseAndValidateBackupJson("{not valid json");
    expect(badJson.ok).toBe(false);

    const incomplete = parseAndValidateBackupJson(JSON.stringify({ users: [] }));
    expect(incomplete.ok).toBe(false);

    const validExport = JSON.stringify({
      schemaVersion: "songa-demo-v1",
      db: useDemoStore.getState().db,
    });
    const parsed = parseAndValidateBackupJson(validExport);
    expect(parsed.ok).toBe(true);

    // Reject import with zero active super_admins
    const dbNoSuper = structuredClone(useDemoStore.getState().db);
    dbNoSuper.users = dbNoSuper.users.filter((u) => u.role !== "super_admin");
    const blocked = parseAndValidateBackupJson(JSON.stringify(dbNoSuper));
    expect(blocked.ok).toBe(false);
  });
});
