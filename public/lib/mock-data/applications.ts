import { subDays } from "date-fns";
import type { Application, ApplicationStatus } from "@/types";
import { generateReference } from "@/lib/utils/formatters";

const STATUS_DISTRIBUTION: ApplicationStatus[] = [
  "draft",
  "submitted",
  "under_review",
  "information_required",
  "accepted",
  "rejected",
  "waitlisted",
  "withdrawn",
  "enrolled",
];

export function createSeedApplications(now: Date = new Date()): Application[] {
  const year = now.getFullYear();
  const apps: Application[] = [];

  // Aline Uwase's 2 specific applications (Section 7.2)
  apps.push({
    id: "app_001",
    reference: generateReference(1, year),
    applicantId: "usr_demo_applicant",
    opportunityId: "opp_001",
    programId: "prg_leadership_academy",
    status: "under_review",
    currentStep: 7,
    personal: {
      firstName: "Aline",
      lastName: "Uwase",
      email: "applicant@demo.songa.test",
      phone: "+250788100001",
      country: "Rwanda",
      city: "Kigali",
      dateOfBirth: "2006-05-14",
      gender: "Female",
    },
    education: {
      currentLevel: "University",
      institution: "University of Rwanda",
      yearOrLevel: "Year 2",
      fieldOfStudy: "Business Administration",
      highestQualification: "A-Level Certificate",
    },
    motivation: {
      whyOpportunity:
        "I am applying to the Leadership Academy Bootcamp because I want to sharpen my leadership discipline and prepare intentionally for community service opportunities in Kigali.",
      whatToGain:
        "I hope to strengthen my self-leadership, collaboration, and communication habits alongside peers who share a commitment to integrity.",
      howToServe:
        "After the bootcamp, I plan to mentor younger secondary students in my neighborhood so they can also discover and prepare for opportunities.",
    },
    experience: {
      leadershipRoles: "Class representative in secondary school",
      volunteering: "Community clean-up organizer in Gasabo",
      skills: ["Communication", "Teamwork", "Time management"],
      preferredCohortId: "coh_bootcamp_upcoming",
      preferredMode: "in_person",
      heardFrom: "LinkedIn",
    },
    documents: [
      {
        id: "doc_app_001_id",
        ownerId: "usr_demo_applicant",
        name: "aline-national-id-sample.pdf",
        sizeBytes: 245000,
        mimeType: "application/pdf",
        category: "ID / Passport",
        uploadStatus: "uploaded",
        uploadedAt: subDays(now, 8).toISOString(),
        simulated: true,
      },
    ],
    reviewNotes: [
      {
        id: "note_001",
        authorId: "usr_demo_coordinator",
        authorRole: "coordinator",
        note: "Strong motivation statement aligned with Preparation Before Opportunity.",
        createdAt: subDays(now, 3).toISOString(),
        visibleToApplicant: false,
      },
    ],
    recommendation: "accept",
    declarationAccepted: true,
    submittedAt: subDays(now, 7).toISOString(),
    updatedAt: subDays(now, 3).toISOString(),
    history: [
      {
        id: "hist_001_1",
        changedById: "usr_demo_applicant",
        changedAt: subDays(now, 7).toISOString(),
        from: "draft",
        to: "submitted",
        note: "Application submitted by applicant.",
      },
      {
        id: "hist_001_2",
        changedById: "usr_demo_coordinator",
        changedAt: subDays(now, 3).toISOString(),
        from: "submitted",
        to: "under_review",
        note: "Moved to review queue.",
      },
    ],
  });

  apps.push({
    id: "app_002",
    reference: generateReference(2, year),
    applicantId: "usr_demo_applicant",
    opportunityId: "opp_003",
    programId: "prg_girls_initiative",
    status: "draft",
    currentStep: 4,
    personal: {
      firstName: "Aline",
      lastName: "Uwase",
      email: "applicant@demo.songa.test",
      phone: "+250788100001",
      country: "Rwanda",
      city: "Kigali",
      dateOfBirth: "2006-05-14",
      gender: "Female",
    },
    education: {
      currentLevel: "University",
      institution: "University of Rwanda",
      yearOrLevel: "Year 2",
      fieldOfStudy: "Business Administration",
      highestQualification: "A-Level Certificate",
    },
    motivation: {
      whyOpportunity: "Interested in learning web development fundamentals through Tech Sisters.",
      whatToGain: "",
      howToServe: "",
    },
    experience: {
      leadershipRoles: "",
      volunteering: "",
      skills: ["Problem solving"],
      codingExperience: "beginner",
      hasDeviceAccess: true,
      hasInternetAccess: true,
      preferredMode: "hybrid",
    },
    documents: [],
    reviewNotes: [],
    updatedAt: subDays(now, 2).toISOString(),
    history: [],
  });

  // Remaining 43 applications for 45 total
  for (let i = 3; i <= 45; i++) {
    const status = STATUS_DISTRIBUTION[(i - 1) % STATUS_DISTRIBUTION.length];
    const isGirlsProgram = i % 3 === 0;
    const programId = isGirlsProgram
      ? "prg_girls_initiative"
      : "prg_leadership_academy";
    const opportunityId = isGirlsProgram
      ? i % 2 === 0
        ? "opp_003"
        : "opp_008"
      : i % 2 === 0
        ? "opp_001"
        : "opp_004";
    const applicantIndex = ((i - 3) % 18) + 1;
    const applicantId =
      status === "enrolled"
        ? i % 2 === 0
          ? "usr_demo_participant"
          : "usr_demo_techsister"
        : `usr_sample_${String(applicantIndex).padStart(3, "0")}`;

    const isMinor = applicantIndex % 6 === 0 || applicantIndex % 9 === 0;
    const createdOffset = 40 - (i % 35);

    apps.push({
      id: `app_${String(i).padStart(3, "0")}`,
      reference: generateReference(i, year),
      applicantId,
      opportunityId,
      programId,
      status,
      currentStep: status === "draft" ? 3 : 7,
      personal: {
        firstName: `Applicant${applicantIndex}`,
        lastName: `Demo${i}`,
        email: `applicant.${i}@demo.songa.test`,
        phone: `+2507882${String(10000 + i * 31).slice(0, 5)}`,
        country: "Rwanda",
        city: i % 4 === 0 ? "Huye" : "Kigali",
        dateOfBirth: isMinor ? "2010-03-10" : "2004-08-22",
        gender: isGirlsProgram ? "Female" : i % 2 === 0 ? "Male" : "Female",
        guardian: isMinor
          ? {
              guardianName: `Guardian Demo ${i}`,
              relationship: "Parent",
              guardianPhone: `+2507885${String(10000 + i).slice(0, 5)}`,
              consentGiven: true,
              consentDate: subDays(now, createdOffset + 1).toISOString(),
            }
          : undefined,
      },
      education: {
        currentLevel: isMinor ? "Secondary" : "University",
        institution: isMinor ? "Lycee de Kigali" : "University of Rwanda",
        yearOrLevel: isMinor ? "S5" : "Year 1",
        fieldOfStudy: isGirlsProgram ? "Computer Science" : "Leadership & Humanities",
        highestQualification: isMinor ? "O-Level" : "A-Level",
      },
      motivation: {
        whyOpportunity:
          "Sample motivation text explaining interest in preparing skills and character with Songa.",
        whatToGain:
          "Practical mentorship, confidence, and stronger readiness for future service.",
        howToServe:
          "By collaborating with peers and supporting younger students in my community.",
      },
      experience: {
        leadershipRoles: "Peer club member",
        volunteering: "School library helper",
        skills: ["Communication", "Teamwork"],
        codingExperience: isGirlsProgram ? "none" : undefined,
        hasDeviceAccess: true,
        hasInternetAccess: true,
        preferredMode: isGirlsProgram ? "hybrid" : "in_person",
        heardFrom: "School session",
      },
      documents:
        status === "draft"
          ? []
          : [
              {
                id: `doc_app_${i}`,
                ownerId: applicantId,
                name: `supporting-doc-${i}.pdf`,
                sizeBytes: 184000,
                mimeType: "application/pdf",
                category: isMinor ? "Guardian Consent" : "ID / Passport",
                uploadStatus: "uploaded",
                uploadedAt: subDays(now, createdOffset).toISOString(),
                simulated: true,
              },
            ],
      reviewNotes:
        status === "information_required"
          ? [
              {
                id: `note_${i}`,
                authorId: "usr_demo_coordinator",
                authorRole: "coordinator",
                note: "Please clarify your weekly availability for Kigali sessions.",
                createdAt: subDays(now, 4).toISOString(),
                visibleToApplicant: true,
              },
            ]
          : [],
      recommendation:
        status === "accepted" || status === "enrolled"
          ? "accept"
          : status === "waitlisted"
            ? "waitlist"
            : status === "rejected"
              ? "reject"
              : undefined,
      declarationAccepted: status !== "draft",
      submittedAt:
        status === "draft" ? undefined : subDays(now, createdOffset).toISOString(),
      updatedAt: subDays(now, Math.max(1, createdOffset - 2)).toISOString(),
      history:
        status === "draft"
          ? []
          : [
              {
                id: `hist_${i}_1`,
                changedById: applicantId,
                changedAt: subDays(now, createdOffset).toISOString(),
                from: "draft",
                to: "submitted",
              },
              ...(status !== "submitted"
                ? [
                    {
                      id: `hist_${i}_2`,
                      changedById: "usr_demo_manager",
                      changedAt: subDays(now, Math.max(1, createdOffset - 2)).toISOString(),
                      from: "submitted" as const,
                      to: status,
                    },
                  ]
                : []),
            ],
    });
  }

  return apps;
}
