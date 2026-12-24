import { beforeEach, describe, expect, it } from "vitest";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { computeFinanceTotals } from "@/features/finance/finance-selectors";
import {
  cmsService,
  financeService,
  notificationsService,
  operationsService,
  usersService,
} from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { buildCsvContent } from "@/lib/utils/csv";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 13 shared features & cross-portal state consistency", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore.getState().switchDemoRole("admin", "usr_demo_admin");
  });

  it("propagates new programs, application status changes, enrollments, and notifications", async () => {
    const programCountBefore = useDemoStore.getState().db.programs.length;
    const newProg = await operationsService.saveProgram(
      {
        name: "Songa Young Innovators",
        audience: "Youth aged 16–28",
        mission: "Prepare emerging builders.",
        description: "Practical civic problem solving.",
      },
      "usr_demo_admin"
    );
    expect(useDemoStore.getState().db.programs.length).toBe(
      programCountBefore + 1
    );
    expect(
      useDemoStore.getState().db.programs.some((p) => p.id === newProg.id)
    ).toBe(true);

    // Application status decision notifies applicant and updates coordinator & applicant state
    const coordScopeBefore = getCoordinatorScope(
      useDemoStore.getState().db,
      "usr_demo_coordinator"
    );
    const targetApp = coordScopeBefore.applications.find(
      (a) => a.status === "submitted" || a.status === "under_review"
    )!;

    const notifCountBefore = useDemoStore
      .getState()
      .db.notifications.filter(
        (n) => n.userId === targetApp.applicantId && !n.read
      ).length;

    await operationsService.bulkDecideApplications({
      applicationIds: [targetApp.id],
      status: "accepted",
      note: "Welcome to Cohort",
      actorId: "usr_demo_manager",
    });

    const updatedApp = useDemoStore
      .getState()
      .db.applications.find((a) => a.id === targetApp.id)!;
    expect(updatedApp.status).toBe("accepted");

    const applicantUnreadAfter = useDemoStore
      .getState()
      .db.notifications.filter(
        (n) => n.userId === targetApp.applicantId && !n.read
      ).length;
    expect(applicantUnreadAfter).toBe(notifCountBefore + 1);

    // Marking notifications read updates unread counts everywhere
    await notificationsService.markAllRead(targetApp.applicantId);
    const unreadAfterMarkAll = useDemoStore
      .getState()
      .db.notifications.filter(
        (n) => n.userId === targetApp.applicantId && !n.read
      ).length;
    expect(unreadAfterMarkAll).toBe(0);

    // Enrolling accepted applicant creates an enrollment record
    const enrollmentsBefore = useDemoStore.getState().db.enrollments.length;
    const enrollment = await operationsService.enrollApplicantIntoCohort({
      applicationId: targetApp.id,
      cohortId: "coh_bootcamp_upcoming",
      actorId: "usr_demo_coordinator",
    });
    expect(useDemoStore.getState().db.enrollments.length).toBe(
      enrollmentsBefore + 1
    );
    expect(enrollment.participantId).toBe(targetApp.applicantId);
  });

  it("updates active header user on profile edit, reflects CMS updates publicly, and syncs scrunchies sales to finance", async () => {
    // 1. Profile edit updates getActiveDemoUser + audit log
    await usersService.updateProfile("usr_demo_admin", {
      firstName: "Aline",
      lastName: "Mukamana",
    });
    const active = getActiveDemoUser(useDemoStore.getState());
    expect(active?.firstName).toBe("Aline");
    expect(
      useDemoStore
        .getState()
        .db.auditLogs.some((l) =>
          l.description.includes("usr_demo_admin")
        )
    ).toBe(true);

    // 2. Article publish updates store articles list
    const published = await cmsService.saveArticle(
      {
        title: "Cross-Portal Announcement Test",
        excerpt: "Public news sync.",
        body: "Published for all visitors.",
        category: "Announcements",
        authorId: "usr_demo_content",
        status: "published",
        publishAt: new Date().toISOString(),
      },
      "usr_demo_content"
    );
    expect(
      useDemoStore
        .getState()
        .db.articles.some(
          (a) => a.id === published.id && a.status === "published"
        )
    ).toBe(true);

    // 3. Scrunchie sale updates both stock and finance totals
    const beforeTotals = computeFinanceTotals(
      useDemoStore.getState().db.transactions
    );
    const product = useDemoStore
      .getState()
      .db.products.find((p) => p.stock >= 2)!;
    const initialStock = product.stock;

    await financeService.recordSale(
      {
        productId: product.id,
        quantity: 2,
        unitPriceRwf: product.priceRwf,
        date: "2027-02-10",
        channel: "Direct",
      },
      "usr_demo_finance"
    );

    const afterTotals = computeFinanceTotals(
      useDemoStore.getState().db.transactions
    );
    expect(afterTotals.totalIncome).toBe(
      beforeTotals.totalIncome + 2 * product.priceRwf
    );
    expect(
      useDemoStore.getState().db.products.find((p) => p.id === product.id)
        ?.stock
    ).toBe(initialStock - 2);
  });

  it("generates UTF-8 BOM CSV output for Excel compatibility", () => {
    const csv = buildCsvContent(
      [{ name: 'Kigali, "Hub"', amount: 2500 }],
      [
        { header: "Name", accessor: (r) => r.name },
        { header: "Amount", accessor: (r) => r.amount },
      ]
    );
    expect(csv.startsWith("\uFEFFName,Amount\r\n")).toBe(true);
    expect(csv).toContain('"Kigali, ""Hub""",2500');
  });
});
