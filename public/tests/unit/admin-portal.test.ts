import { beforeEach, describe, expect, it } from "vitest";
import { adminService, cmsService, contentService, operationsService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 11 administrator portal & governance restrictions", () => {
  beforeEach(() => {
    loadSampleData();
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

  it("posts full-detail opportunity visible on public /opportunities and /opportunities/[slug]", async () => {
    const opp = await cmsService.saveOpportunity(
      {
        title: "Kigali Community Impact Fellowship",
        programId: "prg_leadership_academy",
        activityId: "act_bootcamp",
        category: "Bootcamp",
        status: "open",
        mode: "hybrid",
        location: "Kigali, Rwanda",
        opensAt: new Date().toISOString(),
        deadline: "2027-06-30T23:59:59Z",
        startDate: "2027-07-15T09:00:00Z",
        ageMin: 18,
        ageMax: 30,
        genderFocus: "all",
        summary: "Six-week community impact incubator in Kigali.",
        description:
          "Detailed fellowship curriculum covering leadership, project design, and community impact.",
        eligibility: ["Resident in Rwanda aged 18-30"],
        benefits: ["Weekly mentoring", "Project clinic"],
        requirements: ["Online form", "Motivation response"],
      },
      "usr_demo_admin"
    );

    const publicList = useDemoStore
      .getState()
      .db.opportunities.filter((o) => o.status !== "draft");
    expect(publicList[0]?.slug).toBe(opp.slug);
    expect(publicList[0]?.eligibility).toContain("Resident in Rwanda aged 18-30");
    expect(publicList[0]?.benefits).toContain("Weekly mentoring");
    expect(publicList[0]?.requirements).toContain("Online form");
    expect(publicList[0]?.startDate).toBe("2027-07-15T09:00:00Z");
  });

  it("posts a Leadership Academy course visible with full details and apply eligibility", async () => {
    const act = await operationsService.createActivity(
      {
        programId: "prg_leadership_academy",
        name: "Ethical Leadership Foundations",
        description: "Core leadership skills and ethical decision-making.",
        status: "active",
        type: "course",
      },
      "usr_demo_admin"
    );

    const opp = await cmsService.saveOpportunity(
      {
        title: "Ethical Leadership Foundations",
        programId: "prg_leadership_academy",
        activityId: act.id,
        category: "Course",
        status: "open",
        mode: "hybrid",
        location: "Kigali, Rwanda",
        opensAt: "2027-01-10T00:00:00Z",
        deadline: "2027-03-30T23:59:59Z",
        startDate: "2027-04-15T09:00:00Z",
        ageMin: 15,
        ageMax: 35,
        genderFocus: "all",
        summary: "Core leadership skills and ethical decision-making.",
        coverImage: "/images/placeholder-program.svg",
        description:
          "Six-module Leadership Academy course covering character, ownership, teamwork, and civic impact.",
        eligibility: ["Ages 15-35", "Committed to weekly attendance"],
        benefits: ["Course certificate", "Peer leadership labs"],
        requirements: ["Online application", "Motivation paragraph"],
      },
      "usr_demo_admin"
    );

    const db = useDemoStore.getState().db;
    const academyCourses = db.opportunities.filter(
      (o) => o.programId === "prg_leadership_academy" && o.status !== "draft"
    );
    expect(academyCourses.some((c) => c.id === opp.id)).toBe(true);
    expect(academyCourses[0]?.coverImage).toBe("/images/placeholder-program.svg");
    expect(academyCourses[0]?.description).toContain("Six-module");
    expect(academyCourses[0]?.eligibility).toContain("Ages 15-35");
    expect(academyCourses[0]?.benefits).toContain("Course certificate");
    expect(academyCourses[0]?.requirements).toContain("Online application");
    expect(
      db.activities.some(
        (a) => a.id === act.id && a.programId === "prg_leadership_academy"
      )
    ).toBe(true);
  });

  it("delivers public Contact Us messages directly to Admin inbox and notifications", async () => {
    const submitted = await contentService.submitContactMessage({
      name: "Aline Uwase",
      email: "aline@example.com",
      phone: "+250788111222",
      topic: "Programs",
      subject: "Leadership Academy Question",
      message: "Hello, when does the next cohort begin in Kigali?",
    });

    const db = useDemoStore.getState().db;
    const inboxMatch = db.contactMessages.find((m) => m.id === submitted.id);
    expect(inboxMatch).toBeDefined();
    expect(inboxMatch?.status).toBe("new");
    expect(inboxMatch?.assignedTo).toBe("usr_demo_admin");

    const adminNotif = db.notifications.find(
      (n) =>
        n.userId === "usr_demo_admin" &&
        n.category === "Message" &&
        n.title.includes("Leadership Academy Question")
    );
    expect(adminNotif).toBeDefined();
    expect(adminNotif?.read).toBe(false);
    expect(adminNotif?.link).toBe("/admin/messages");
  });
});
