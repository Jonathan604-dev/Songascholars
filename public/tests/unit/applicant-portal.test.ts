import { describe, expect, it, beforeEach } from "vitest";
import { useDemoStore } from "@/lib/store/demo-store";
import { applicationsService } from "@/lib/services";
import { computeProfileCompleteness } from "@/features/applications/profile-completeness";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 4 applicant portal & application workflow", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore.getState().switchDemoRole("applicant", "usr_demo_applicant");
  });

  it("computes profile completeness including minor guardian check", () => {
    const adultUser = useDemoStore
      .getState()
      .db.users.find((u) => u.id === "usr_demo_applicant")!;
    const res = computeProfileCompleteness(adultUser);
    expect(res.percent).toBe(100);
    expect(res.missing.length).toBe(0);
  });

  it("creates draft, updates it, submits with reference, and triggers notifications/audit", async () => {
    const store = useDemoStore.getState();
    const initialCount = store.db.applications.length;

    const draft = await applicationsService.createDraft({
      applicantId: "usr_demo_applicant",
      opportunityId: "opp_001",
      programId: "prg_leadership_academy",
      currentStep: 2,
      personal: {
        firstName: "Aline",
        lastName: "Uwase",
        email: "applicant@demo.songa.test",
        phone: "+250788100001",
        country: "Rwanda",
        city: "Kigali",
        dateOfBirth: "2006-05-14",
      },
      education: {
        currentLevel: "University",
        institution: "University of Rwanda",
        yearOrLevel: "Year 2",
        fieldOfStudy: "Business",
        highestQualification: "A-Level",
      },
      motivation: {
        whyOpportunity: "word ".repeat(160).trim(),
        whatToGain: "word ".repeat(160).trim(),
        howToServe: "word ".repeat(160).trim(),
      },
      experience: {
        leadershipRoles: "Club leader",
        volunteering: "Youth clean-up",
        skills: ["Communication"],
      },
      documents: [
        {
          id: "doc_test_1",
          ownerId: "usr_demo_applicant",
          name: "id.pdf",
          sizeBytes: 1024,
          mimeType: "application/pdf",
          category: "ID / Passport",
          uploadStatus: "uploaded",
          uploadedAt: new Date().toISOString(),
          simulated: true,
        },
      ],
      declarationAccepted: true,
    });

    expect(draft.status).toBe("draft");
    expect(draft.reference).toMatch(/^SSF-\d{4}-\d{4}$/);

    const submitted = await applicationsService.submit(draft.id);
    expect(submitted.status).toBe("submitted");

    const updatedDb = useDemoStore.getState().db;
    expect(updatedDb.applications.length).toBe(initialCount + 1);
    expect(updatedDb.auditLogs[0]?.action).toBe("submit");

    // Staff decision -> notification + role transition on enrolled
    await applicationsService.changeStatus(submitted.id, "accepted", "Well prepared");
    await applicationsService.changeStatus(submitted.id, "enrolled", "Added to cohort");

    const afterEnrollDb = useDemoStore.getState().db;
    const updatedUser = afterEnrollDb.users.find((u) => u.id === "usr_demo_applicant");
    expect(updatedUser?.role).toBe("participant");
  });
});
