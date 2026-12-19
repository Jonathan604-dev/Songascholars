import { describe, expect, it } from "vitest";
// The backend's own strict request schemas: the adapter must always produce bodies they accept.
import { updateApplicationBodySchema } from "../../../bakend_api/src/validators/applications.validator";
import {
  buildLiveApplicationPatch,
  extractItems,
  mapLiveApplication,
  normalizeOpportunity,
  type LiveApplicationPatchInput,
} from "@/features/applications/live-application-adapter";

const DOC_ID = "0d6f2b9e-6f0a-4c1e-9d8a-2b6a3f1c9e11";
const COHORT_ID = "7a1c2e3d-4b5f-4a6b-8c7d-9e0f1a2b3c4d";

function fullInput(): LiveApplicationPatchInput {
  return {
    currentStep: 7,
    personal: {
      firstName: "Aline",
      lastName: "Uwase",
      email: "aline@example.org",
      phone: "+250788000000",
      country: "Rwanda",
      city: "Kigali",
      dateOfBirth: "2009-04-12",
      gender: "Female",
      guardian: {
        guardianName: "Marie Uwase",
        relationship: "Mother",
        guardianPhone: "+250788111111",
        guardianEmail: "",
        consentGiven: true,
        consentDate: "2026-12-01",
      },
    },
    education: {
      currentLevel: "Secondary",
      institution: "Lycée de Kigali",
      yearOrLevel: "S5",
      fieldOfStudy: "Sciences",
      highestQualification: "O-Level",
    },
    motivation: {
      whyOpportunity: "Because…",
      whatToGain: "Skills",
      howToServe: "Mentoring",
    },
    experience: {
      leadershipRoles: "Class rep",
      volunteering: "",
      skills: ["Leadership"],
      codingExperience: "beginner",
      hasDeviceAccess: true,
      hasInternetAccess: false,
      preferredCohortId: COHORT_ID,
      preferredMode: "hybrid",
      heardFrom: "Website",
    },
    documents: [
      {
        id: DOC_ID,
        ownerId: "u",
        name: "id.pdf",
        sizeBytes: 10,
        mimeType: "application/pdf",
        category: "ID / Passport",
        uploadStatus: "uploaded",
        uploadedAt: "2026-12-19T00:00:00Z",
        simulated: true,
      },
    ],
    declarationAccepted: true,
  };
}

describe("live application adapter", () => {
  it("builds a complete PATCH body accepted by the backend schema", () => {
    const patch = buildLiveApplicationPatch(fullInput());
    const parsed = updateApplicationBodySchema.safeParse(patch);
    expect(parsed.success, JSON.stringify(parsed.error?.flatten())).toBe(true);
    expect(patch.currentStep).toBe(6); // backend allows 1–6; wizard review step is 7
    expect(patch.personalInfo.guardian).not.toHaveProperty("consentDate");
    expect(patch.personalInfo.guardian).not.toHaveProperty("guardianEmail");
    expect(patch.documentIds).toEqual([DOC_ID]);
    expect(patch.experienceInfo.preferredCohortId).toBe(COHORT_ID);
  });

  it("drops half-filled and invalid fields so autosave never fails validation", () => {
    const input = fullInput();
    input.personal = {
      ...input.personal,
      firstName: "A",
      email: "aline@",
      phone: "07",
      city: "",
      dateOfBirth: "12/04/2009",
      guardian: {
        guardianName: "M",
        relationship: "",
        guardianPhone: "",
        consentGiven: false,
      },
    };
    input.experience.preferredCohortId = "cohort_demo_1";
    input.documents[0] = { ...input.documents[0], id: "doc_123" };

    const patch = buildLiveApplicationPatch(input);
    const parsed = updateApplicationBodySchema.safeParse(patch);
    expect(parsed.success, JSON.stringify(parsed.error?.flatten())).toBe(true);
    expect(patch.personalInfo).toEqual({
      lastName: "Uwase",
      country: "Rwanda",
      gender: "Female",
    });
    expect(patch.experienceInfo).not.toHaveProperty("preferredCohortId");
    expect(patch.experienceInfo).not.toHaveProperty("volunteering");
    expect(patch.documentIds).toEqual([]);
  });

  it("normalizes raw snake_case opportunity rows from the public API", () => {
    const items = extractItems({
      items: [
        {
          id: "o1",
          slug: "s",
          title: "T",
          program_id: "p1",
          activity_id: "a1",
          age_min: 15,
          age_max: 24,
          mode: "online",
          status: "open",
          deadline: "2027-01-31",
          cover_image_url: "https://img",
        },
      ],
    });
    const opp = normalizeOpportunity(items[0]);
    expect(opp).toMatchObject({
      programId: "p1",
      activityId: "a1",
      ageMin: 15,
      ageMax: 24,
      mode: "online",
      coverImage: "https://img",
    });
  });

  it("maps an application detail row, including notes, history and documents", () => {
    const app = mapLiveApplication({
      id: "app1",
      reference: "SSF-2026-0001",
      applicant_id: "u1",
      opportunity_id: "o1",
      program_id: "p1",
      status: "information_required",
      current_step: 4,
      personal_info: { firstName: "Aline" },
      education_info: {},
      motivation: { whyOpportunity: "x" },
      experience_info: { skills: ["Teamwork"] },
      declaration_accepted: false,
      submitted_at: null,
      updated_at: "2026-12-19T10:00:00Z",
      reviewNotes: [
        { id: "n1", author_id: "c1", author_role: "coordinator", note: "Add ID", visible_to_applicant: true, created_at: "2026-12-19" },
      ],
      history: [
        { id: "h1", changed_by_id: "u1", from_status: null, to_status: "draft", changed_at: "2026-12-18" },
      ],
      documents: [
        { id: DOC_ID, file_name: "id.pdf", size_bytes: "2048", mime_type: "application/pdf", category: "ID / Passport", created_at: "2026-12-18" },
      ],
    });
    expect(app.status).toBe("information_required");
    expect(app.personal.firstName).toBe("Aline");
    expect(app.motivation).toEqual({ whyOpportunity: "x", whatToGain: "", howToServe: "" });
    expect(app.experience.skills).toEqual(["Teamwork"]);
    expect(app.reviewNotes[0]).toMatchObject({ visibleToApplicant: true, authorRole: "coordinator" });
    expect(app.history[0]).toMatchObject({ from: "new", to: "draft" });
    expect(app.documents[0]).toMatchObject({ name: "id.pdf", sizeBytes: 2048, ownerId: "u1" });
  });
});
