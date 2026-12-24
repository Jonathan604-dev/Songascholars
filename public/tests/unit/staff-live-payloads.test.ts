import { beforeEach, describe, expect, it, vi } from "vitest";
// The backend's own strict request schemas: every live write must produce bodies they accept.
import {
  createActivityBodySchema,
  createArticleBodySchema,
  createCohortBodySchema,
  createEvaluationBodySchema,
  createEventBodySchema,
  createOpportunityBodySchema,
  createProductBodySchema,
  createProgramBodySchema,
  createSaleBodySchema,
  createTestimonialBodySchema,
  createTransactionBodySchema,
  updateContactMessageBodySchema,
} from "../../../bakend_api/src/validators/operations.validator";
import {
  createUserBodySchema,
  updatePlatformSettingsBodySchema,
  updateRoleMatrixBodySchema,
  updateUserBodySchema,
} from "../../../bakend_api/src/validators/admin.validator";

vi.mock("@/lib/config/site.config", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/config/site.config")>();
  return { ...mod, siteConfig: { ...mod.siteConfig, demoMode: false } };
});

const calls: Record<string, unknown[]> = {};
vi.mock("@/lib/api/staff-api", () => ({
  liveStaffApi: new Proxy(
    {},
    {
      get: (_t, name: string) =>
        async (...args: unknown[]) => {
          calls[name] = args;
          return { id: "11111111-1111-4111-8111-111111111111" };
        },
    }
  ),
}));
vi.mock("@/lib/api/staff-sync", () => ({ refreshAfterStaffWrite: async () => {} }));

const { cmsService } = await import("@/lib/services/cms.service");
const { financeService } = await import("@/lib/services/finance.service");
const { adminService } = await import("@/lib/services/admin.service");
const { operationsService } = await import("@/lib/services/operations.service");
const { DEFAULT_PERMISSION_MATRIX } = await import("@/lib/permissions/permission-matrix");

const P = "0d6f2b9e-6f0a-4c1e-9d8a-2b6a3f1c9e11";
const A = "7a1c2e3d-4b5f-4a6b-8c7d-9e0f1a2b3c4d";
const body = (name: string, index = 0) => calls[name]?.[index];

describe("live staff writes match backend schemas", () => {
  beforeEach(() => {
    for (const k of Object.keys(calls)) delete calls[k];
  });

  it("CMS: article, testimonial, opportunity, contact message", async () => {
    await cmsService.saveArticle(
      {
        title: "Kigali bootcamp recap",
        excerpt: "What we learned",
        body: "A long enough body for the article.",
        category: "Stories",
        authorId: "x",
        status: "published",
        publishAt: "2026-05-01",
      },
      "x"
    );
    expect(createArticleBodySchema.safeParse(body("createArticle")).error).toBeUndefined();

    await cmsService.saveTestimonial(
      { personName: "Aline", quote: "It changed my path", programId: "prg_demo", consentRecorded: true, verified: true, status: "approved" },
      "x"
    );
    expect(createTestimonialBodySchema.safeParse(body("createTestimonial")).error).toBeUndefined();

    await cmsService.saveOpportunity(
      {
        title: "Leadership Bootcamp",
        programId: P,
        activityId: A,
        category: "Bootcamp",
        summary: "Five days of training",
        description: "An intensive bootcamp for young leaders.",
        eligibility: ["18-25"],
        benefits: [],
        requirements: [],
        ageMin: 18,
        ageMax: 25,
        genderFocus: "all",
        location: "Kigali",
        mode: "in_person",
        opensAt: "2026-06-01",
        deadline: "2026-06-30",
        status: "open",
      },
      "x"
    );
    expect(createOpportunityBodySchema.safeParse(body("createOpportunity")).error).toBeUndefined();

    await cmsService.updateContactMessage("m", { status: "replied", internalNotes: "Called back", assignedTo: "usr_demo" }, "x");
    expect(updateContactMessageBodySchema.safeParse(body("updateMessage", 1)).error).toBeUndefined();
  });

  it("Finance: transaction, product, sale", async () => {
    await financeService.recordTransaction(
      {
        type: "income",
        category: "Grant",
        amountRwf: 250000.4,
        date: "2026-04-02T10:00:00Z",
        programId: "prg_demo",
        reference: "",
        description: "Partner grant",
        attachments: [],
        recordedBy: "x",
      },
      "x"
    );
    expect(createTransactionBodySchema.safeParse(body("createTransaction")).error).toBeUndefined();

    await financeService.saveProduct({ name: "Scrunchie", colour: "Red", priceRwf: 2000, stock: 10, status: "available" }, "x");
    expect(createProductBodySchema.safeParse(body("createProduct")).error).toBeUndefined();

    await financeService.recordSale({ productId: P, quantity: 2, unitPriceRwf: 2000, date: "2026-04-02", channel: "Event" }, "x");
    expect(createSaleBodySchema.safeParse(body("recordSale")).error).toBeUndefined();
  });

  it("Admin: invite, update, settings, permission matrix", async () => {
    await adminService.inviteUser(
      { firstName: "Eric", lastName: "Nkusi", email: "eric@songa.rw", phone: "", country: "Rwanda", role: "finance", assignedProgramIds: ["prg_demo", P] },
      "x",
      "admin"
    );
    const invite = createUserBodySchema.safeParse(body("createUser"));
    expect(invite.error).toBeUndefined();
    expect(invite.data?.assignedProgramIds).toEqual([P]);

    await adminService.updateUserProfileAndRole(
      { targetUserId: "u", firstName: "Eric", lastName: "Nkusi", email: "e@x.rw", country: "Rwanda", role: "manager" },
      "x",
      "admin"
    );
    expect(updateUserBodySchema.safeParse(body("updateUser", 1)).error).toBeUndefined();

    await adminService.updatePlatformSettings({ defaultPageSize: 25, coordinatorsCanApproveApplications: true }, "x");
    expect(updatePlatformSettingsBodySchema.safeParse(body("updateSettings")).error).toBeUndefined();

    await adminService.updatePermissionMatrix(DEFAULT_PERMISSION_MATRIX, "x");
    expect(updateRoleMatrixBodySchema.safeParse({ entries: body("updateRoleMatrix") }).error).toBeUndefined();
  });

  it("createActivity sends a body the server accepts", async () => {
    await operationsService.createActivity(
      {
        programId: "11111111-1111-4111-8111-111111111111",
        name: "Robotics Club",
        description: "Weekly robotics sessions",
        type: "training",
        status: "active",
        plannedYear: undefined,
      },
      "u1"
    );
    expect(() => createActivityBodySchema.parse(calls.createActivity?.[0])).not.toThrow();
  });

  it("Operations: event, program, cohort, evaluation", async () => {
    await operationsService.saveEvent(
      {
        slug: "",
        title: "Career Compass",
        category: "Career Compass",
        description: "Career talks for students",
        date: "2026-07-10",
        startTime: "09:00",
        endTime: "12:00",
        location: "Kigali",
        mode: "in_person",
        capacity: 80,
        status: "upcoming",
        programId: "prg_demo",
      },
      "x"
    );
    expect(createEventBodySchema.safeParse(body("createEvent")).error).toBeUndefined();

    await operationsService.saveProgram(
      { name: "Tech Sisters", audience: "Young women", mission: "Build skills", description: "A tech program" },
      "x"
    );
    expect(createProgramBodySchema.safeParse(body("createProgram")).error).toBeUndefined();

    await operationsService.saveCohort(
      {
        activityId: A,
        name: "Cohort 2026",
        startDate: "2026-08-01",
        endDate: "2026-09-01",
        location: "Kigali",
        capacity: 30,
        mentorIds: ["usr_demo"],
        status: "upcoming",
      },
      "x"
    );
    expect(createCohortBodySchema.safeParse(body("createCohort")).error).toBeUndefined();

    await operationsService.saveEvaluation(
      {
        programId: P,
        objectives: ["Reach 100 girls", " "],
        expectedOutcomes: [],
        indicators: [{ name: "Reach", target: "100", currentDemoValue: "0" }],
        notes: "",
        recommendations: "",
        status: "draft",
      },
      "x"
    );
    expect(createEvaluationBodySchema.safeParse(body("createEvaluation")).error).toBeUndefined();
  });
});
