import { beforeEach, describe, expect, it } from "vitest";
import { adminService, operationsService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";

describe("Phase 11 administrator portal & governance restrictions", () => {
  beforeEach(() => {
    useDemoStore.getState().resetDemoData();
    useDemoStore.getState().switchDemoRole("admin", "usr_demo_admin");
  });

  it("blocks admin from assigning or modifying super_admin accounts", async () => {
    const superAdmin = useDemoStore
      .getState()
      .db.users.find((u) => u.role === "super_admin")!;
    const coordinator = useDemoStore
      .getState()
      .db.users.find((u) => u.role === "coordinator")!;

    await expect(
      adminService.toggleUserStatus(
        superAdmin.id,
        "deactivated",
        "usr_demo_admin",
        "admin"
      )
    ).rejects.toThrow(/super administrator/i);

    await expect(
      adminService.updateUserProfileAndRole(
        {
          targetUserId: coordinator.id,
          firstName: coordinator.firstName,
          lastName: coordinator.lastName,
          email: coordinator.email,
          country: coordinator.country,
          role: "super_admin",
        },
        "usr_demo_admin",
        "admin"
      )
    ).rejects.toThrow(/super administrator/i);

    await expect(
      adminService.inviteUser(
        {
          firstName: "Blocked",
          lastName: "Invite",
          email: "blocked-super@songa.demo",
          country: "Rwanda",
          role: "super_admin",
        },
        "usr_demo_admin",
        "admin"
      )
    ).rejects.toThrow(/super administrator/i);
  });

  it("invites staff, assigns mentor to cohort, and saves platform preferences", async () => {
    const invited = await adminService.inviteUser(
      {
        firstName: "Grace",
        lastName: "Ingabire",
        email: "grace.mentor@songa.demo",
        country: "Rwanda",
        role: "mentor",
      },
      "usr_demo_admin",
      "admin"
    );

    expect(invited.status).toBe("pending_verification");
    expect(invited.role).toBe("mentor");

    const cohort = useDemoStore.getState().db.cohorts[0]!;
    await adminService.toggleMentorCohortAssignment({
      cohortId: cohort.id,
      mentorId: invited.id,
      assign: true,
      actorId: "usr_demo_admin",
    });

    const updatedCohort = useDemoStore
      .getState()
      .db.cohorts.find((c) => c.id === cohort.id)!;
    expect(updatedCohort.mentorIds).toContain(invited.id);

    await adminService.updatePlatformSettings(
      { defaultPageSize: 20, applicationReminderDays: 5 },
      "usr_demo_admin"
    );

    const settings = useDemoStore.getState().db.platformSettings;
    expect(settings.defaultPageSize).toBe(20);
    expect(settings.applicationReminderDays).toBe(5);
  });

  it("creates a program that propagates across store state", async () => {
    const created = await operationsService.saveProgram(
      {
        name: "Songa Civic Fellows",
        shortName: "Civic Fellows",
        audience: "Youth aged 18–30",
        mission: "Preparing civic leaders across Rwanda.",
        description: "Practical governance and community organizing.",
      },
      "usr_demo_admin"
    );

    expect(
      useDemoStore.getState().db.programs.some((p) => p.id === created.id)
    ).toBe(true);
  });
});
