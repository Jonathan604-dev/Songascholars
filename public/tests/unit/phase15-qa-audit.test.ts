import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeEach } from "vitest";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { siteConfig } from "@/lib/config/site.config";
import { can } from "@/lib/permissions/can";
import {
  applicationsService,
  cmsService,
  contentService,
  eventsService,
  financeService,
  learningService,
  operationsService,
} from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import type { RoleKey } from "@/types";
import { loadSampleData } from "../fixtures/seed";

function resolveAppRoutePageExists(href: string): boolean {
  const cleanHref = href.split("#")[0] || "/";
  const routeGroups = ["(public)", "(auth)", "(dashboard)"];
  const segments = cleanHref === "/" ? [] : cleanHref.replace(/^\//, "").split("/");

  // Check top-level directly and inside each App Router route group
  const candidates = [
    path.join(process.cwd(), "app", ...segments, "page.tsx"),
    ...routeGroups.map((group) =>
      path.join(process.cwd(), "app", group, ...segments, "page.tsx")
    ),
  ];

  return candidates.some((candidate) => existsSync(candidate));
}

describe("Phase 15 QA audit — route links, security hygiene & end-to-end flows", () => {
  beforeEach(() => {
    loadSampleData();
  });

  it("verifies every public and role dashboard navigation href resolves to a real App Router page", () => {
    const missingRoutes: string[] = [];

    // Public header + dropdown children
    for (const item of siteConfig.headerNav) {
      if (!resolveAppRoutePageExists(item.href)) {
        missingRoutes.push(item.href);
      }
      if ("children" in item && item.children) {
        for (const child of item.children) {
          if (!resolveAppRoutePageExists(child.href)) {
            missingRoutes.push(child.href);
          }
        }
      }
    }

    // Public footer nav
    for (const group of Object.values(siteConfig.footerNav)) {
      for (const link of group) {
        if (!resolveAppRoutePageExists(link.href)) {
          missingRoutes.push(link.href);
        }
      }
    }

    // All 9 authenticated dashboard navigation items
    for (const role of Object.keys(ROLES_CONFIG) as RoleKey[]) {
      const seenHrefs = new Set<string>();
      const seenLabels = new Set<string>();
      for (const nav of ROLES_CONFIG[role].navItems) {
        expect(seenHrefs.has(nav.href)).toBe(false);
        expect(seenLabels.has(nav.label)).toBe(false);
        seenHrefs.add(nav.href);
        seenLabels.add(nav.label);
        if (!resolveAppRoutePageExists(nav.href)) {
          missingRoutes.push(`${role}:${nav.href}`);
        }
      }
    }

    // Public header nav links must also have unique labels and hrefs
    const headerHrefs = siteConfig.headerNav.map((i) => i.href);
    const headerLabels = siteConfig.headerNav.map((i) => i.label);
    expect(new Set(headerHrefs).size).toBe(headerHrefs.length);
    expect(new Set(headerLabels).size).toBe(headerLabels.length);

    expect(missingRoutes).toEqual([]);
  });

  it("confirms zero plaintext passwords in seeded demo users and labels all 2027 planned activities", () => {
    const db = useDemoStore.getState().db;
    for (const u of db.users) {
      expect("password" in (u as unknown as Record<string, unknown>)).toBe(false);
    }

    const planned2027 = db.activities.filter((a) => a.status === "planned");
    expect(planned2027.length).toBeGreaterThan(0);
    for (const act of planned2027) {
      expect(act.plannedYear).toBe(2027);
    }

    // Public testimonials check: none are auto-approved without consent + verification + non-minor
    const publicTestimonials = db.testimonials.filter(
      (t) => t.status === "approved"
    );
    for (const t of publicTestimonials) {
      expect(t.consentRecorded).toBe(true);
      expect(t.verified).toBe(true);
      expect(Boolean(t.isMinor)).toBe(false);
    }
  });

  it("executes full end-to-end journey: public engagement -> applicant -> coordinator -> manager -> participant -> mentor -> finance -> logout", async () => {
    // 1. Public contact inquiry & event RSVP
    const msg = await contentService.submitContactMessage({
      name: "Claire Uwera",
      email: "claire@example.test",
      subject: "Scrunchies Inquiry",
      message: "Interested in bulk order.",
      topic: "Scrunchies Order",
    });
    expect(msg.status).toBe("new");

    const upcomingEvt = useDemoStore
      .getState()
      .db.events.find((e) => e.status === "upcoming")!;
    const reg = await eventsService.register(upcomingEvt.id, {
      name: "Claire Uwera",
      email: "claire@example.test",
    });
    expect(reg.eventId).toBe(upcomingEvt.id);

    // 2. Applicant creates & submits application
    useDemoStore.getState().switchDemoRole("applicant", "usr_demo_applicant");
    const draft = await applicationsService.createDraft({
      applicantId: "usr_demo_applicant",
      opportunityId: "opp_bootcamp_2027",
      programId: "prg_leadership_academy",
      currentStep: 4,
      personal: {
        firstName: "Aline",
        lastName: "Uwase",
        email: "applicant@demo.songa.test",
        phone: "+250 788 000 001",
        country: "Rwanda",
        city: "Kigali",
        dateOfBirth: "2004-05-10",
      },
      education: {
        currentLevel: "University",
        institution: "University of Rwanda",
        yearOrLevel: "Year 2",
        fieldOfStudy: "Software Engineering",
        highestQualification: "A-Level",
      },
      motivation: {
        whyOpportunity: "To prepare for ethical youth leadership.",
        whatToGain: "Practical communication and leadership confidence.",
        howToServe: "Support peer mentorship in Kigali.",
      },
      experience: {
        leadershipRoles: "Student club secretary",
        volunteering: "Community tutoring",
        skills: ["Public Speaking", "Teamwork"],
      },
      documents: [],
      declarationAccepted: true,
    });
    const submitted = await applicationsService.submit(draft.id);
    expect(submitted.status).toBe("submitted");

    // 3. Coordinator recommends -> Manager accepts -> Coordinator enrolls
    useDemoStore
      .getState()
      .switchDemoRole("coordinator", "usr_demo_coordinator");
    await operationsService.recommendApplication({
      applicationId: submitted.id,
      recommendation: "accept",
      reason: "Clear goals and leadership readiness.",
      actorId: "usr_demo_coordinator",
      actorRole: "coordinator",
    });

    useDemoStore.getState().switchDemoRole("manager", "usr_demo_manager");
    await operationsService.bulkDecideApplications({
      applicationIds: [submitted.id],
      status: "accepted",
      note: "Approved by Manager",
      actorId: "usr_demo_manager",
    });

    useDemoStore
      .getState()
      .switchDemoRole("coordinator", "usr_demo_coordinator");
    const enrollment = await operationsService.enrollApplicantIntoCohort({
      applicationId: submitted.id,
      cohortId: "coh_bootcamp_upcoming",
      actorId: "usr_demo_coordinator",
    });
    expect(enrollment.status).toBe("active");

    // 4. Participant submits assignment -> Mentor grades
    useDemoStore
      .getState()
      .switchDemoRole("participant", "usr_demo_participant");
    const assignment = useDemoStore.getState().db.assignments[0]!;
    const submission = await learningService.submitAssignment({
      assignmentId: assignment.id,
      participantId: "usr_demo_participant",
      textResponse: "My leadership reflection submission.",
    });

    useDemoStore.getState().switchDemoRole("mentor", "usr_demo_mentor");
    await learningService.gradeSubmission(
      submission.id,
      92,
      "Thoughtful community application.",
      "usr_demo_mentor"
    );
    expect(
      useDemoStore
        .getState()
        .db.submissions.find((s) => s.id === submission.id)?.score
    ).toBe(92);

    // 5. Content & Finance cross-checks + permission denial verify
    const applicantUser = useDemoStore
      .getState()
      .db.users.find((u) => u.id === "usr_demo_applicant")!;
    expect(can(applicantUser, "finance:view")).toBe(false);

    useDemoStore.getState().switchDemoRole("content_editor", "usr_demo_content");
    await cmsService.saveArticle(
      {
        title: "QA Verified Briefing",
        excerpt: "End-to-end test briefing",
        body: "Published in browser demo store.",
        category: "Announcements",
        authorId: "usr_demo_content",
        status: "published",
        publishAt: new Date().toISOString(),
      },
      "usr_demo_content"
    );

    useDemoStore.getState().switchDemoRole("finance", "usr_demo_finance");
    const scrunchie = useDemoStore
      .getState()
      .db.products.find((p) => p.stock > 0)!;
    const sale = await financeService.recordSale(
      {
        productId: scrunchie.id,
        quantity: 1,
        unitPriceRwf: scrunchie.priceRwf,
        date: "2027-02-15",
        channel: "Direct",
      },
      "usr_demo_finance"
    );
    expect(sale.quantity).toBe(1);

    // 6. Clean logout clears active session
    useDemoStore.getState().setSession(null);
    expect(useDemoStore.getState().session).toBeNull();
  }, 15000);

  it("contains zero emojis and zero gradient colors across UI, styles, and SVG assets", () => {
    const targetRoots = ["app", "components", "features", "lib", path.join("public", "images")];
    const allowedExts = new Set([".ts", ".tsx", ".css", ".svg"]);
    const files: string[] = [];

    const collect = (dir: string) => {
      if (!existsSync(dir)) return;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          collect(full);
        } else if (allowedExts.has(path.extname(entry.name).toLowerCase())) {
          files.push(full);
        }
      }
    };

    for (const root of targetRoots) {
      collect(path.join(process.cwd(), root));
    }

    expect(files.length).toBeGreaterThan(0);

    const emojiRegex = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF]/;
    const gradientRegex = /\bbg-gradient-|\bbg-linear-|\bbg-radial-|linear-gradient\(|radial-gradient\(|<linearGradient\b|<radialGradient\b/i;

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      expect(emojiRegex.test(content), `Emoji found in ${file}`).toBe(false);
      expect(gradientRegex.test(content), `Gradient found in ${file}`).toBe(false);
    }
  });
});
