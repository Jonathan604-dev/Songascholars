// Converts between the live backend's application/opportunity rows (snake_case)
// and the frontend domain types, and builds PATCH bodies that satisfy the
// backend's strict Zod schemas (unknown keys and invalid partial values are dropped
// so draft autosave never fails on half-filled fields).
import type {
  Application,
  ApplicationEducationInfo,
  ApplicationExperienceInfo,
  ApplicationPersonalInfo,
  ApplicationStatus,
  Opportunity,
  Program,
  ReviewNote,
  RoleKey,
  StatusChange,
  UploadedDocument,
} from "@/types";

type Row = Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pick(row: Row, camel: string, snake: string): unknown {
  return row[camel] !== undefined ? row[camel] : row[snake];
}

function str(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function strArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => String(v)) : [];
}

function obj(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
}

/** Extracts a list from `{ items }`, `{ data: { items } }`, `{ data: [] }` or a bare array. */
export function extractItems(res: unknown): Row[] {
  if (Array.isArray(res)) return res as Row[];
  const o = obj(res);
  if (Array.isArray(o.items)) return o.items as Row[];
  if (Array.isArray(o.data)) return o.data as Row[];
  const nested = obj(o.data);
  if (Array.isArray(nested.items)) return nested.items as Row[];
  return [];
}

/** Accepts both camelCase (frontend) and snake_case (raw DB row) opportunity shapes. */
export function normalizeOpportunity(row: Row): Opportunity {
  return {
    id: str(row.id),
    slug: str(row.slug),
    title: str(row.title),
    programId: str(pick(row, "programId", "program_id")),
    activityId: str(pick(row, "activityId", "activity_id")),
    category: str(row.category, "Course") as Opportunity["category"],
    summary: str(row.summary),
    description: str(row.description),
    eligibility: strArray(row.eligibility),
    benefits: strArray(row.benefits),
    requirements: strArray(row.requirements),
    ageMin: Number(pick(row, "ageMin", "age_min") ?? 15),
    ageMax: Number(pick(row, "ageMax", "age_max") ?? 35),
    genderFocus: (pick(row, "genderFocus", "gender_focus") ?? undefined) as
      | Opportunity["genderFocus"]
      | undefined,
    location: str(row.location),
    mode: str(row.mode, "in_person") as Opportunity["mode"],
    opensAt: str(pick(row, "opensAt", "opens_at")),
    deadline: str(row.deadline),
    startDate: str(pick(row, "startDate", "start_date")) || undefined,
    status: str(row.status, "open") as Opportunity["status"],
    isDemo: true,
    coverImage:
      str(pick(row, "coverImage", "cover_image_url")) || undefined,
  };
}

export function normalizePublicProgram(row: Row): Program {
  const activities = Array.isArray(row.activities) ? (row.activities as Row[]) : [];
  return {
    id: str(row.id),
    slug: str(row.slug),
    name: str(row.name),
    shortName: str(pick(row, "shortName", "short_name")),
    audience: str(row.audience),
    description: str(row.description),
    mission: str(row.mission),
    status: str(row.status, "active") as Program["status"],
    coordinatorIds: [],
    activityIds: activities.map((a) => str(a.id)),
  };
}

function mapDocument(row: Row, ownerId: string): UploadedDocument {
  return {
    id: str(row.id),
    ownerId: str(pick(row, "ownerId", "owner_id"), ownerId),
    name: str(pick(row, "name", "file_name")),
    sizeBytes: Number(pick(row, "sizeBytes", "size_bytes") ?? 0),
    mimeType: str(pick(row, "mimeType", "mime_type")),
    category: str(row.category, "Other") as UploadedDocument["category"],
    uploadStatus: "uploaded",
    uploadedAt: str(pick(row, "uploadedAt", "created_at")),
    simulated: true,
  };
}

/** Maps GET /applications/:id (snake_case row + reviewNotes/history/documents) to `Application`. */
export function mapLiveApplication(row: Row): Application {
  const personal = obj(row.personal_info);
  const education = obj(row.education_info);
  const motivation = obj(row.motivation);
  const experience = obj(row.experience_info);
  const applicantId = str(row.applicant_id);

  const reviewNotes: ReviewNote[] = (Array.isArray(row.reviewNotes) ? (row.reviewNotes as Row[]) : []).map(
    (n) => ({
      id: str(n.id),
      authorId: str(n.author_id),
      authorRole: str(n.author_role) as RoleKey,
      note: str(n.note),
      createdAt: str(n.created_at),
      visibleToApplicant: Boolean(n.visible_to_applicant),
    })
  );

  const history: StatusChange[] = (Array.isArray(row.history) ? (row.history as Row[]) : []).map(
    (h) => ({
      id: str(h.id),
      changedById: str(h.changed_by_id),
      changedAt: str(h.changed_at),
      from: (h.from_status ? str(h.from_status) : "new") as StatusChange["from"],
      to: str(h.to_status) as ApplicationStatus,
      note: h.note ? str(h.note) : undefined,
    })
  );

  return {
    id: str(row.id),
    reference: str(row.reference),
    applicantId,
    opportunityId: str(row.opportunity_id),
    programId: str(row.program_id),
    status: str(row.status, "draft") as ApplicationStatus,
    currentStep: Number(row.current_step ?? 1),
    personal: personal as unknown as ApplicationPersonalInfo,
    education: education as unknown as ApplicationEducationInfo,
    motivation: {
      whyOpportunity: str(motivation.whyOpportunity),
      whatToGain: str(motivation.whatToGain),
      howToServe: str(motivation.howToServe),
    },
    experience: {
      ...(experience as unknown as ApplicationExperienceInfo),
      skills: strArray(experience.skills),
    },
    documents: (Array.isArray(row.documents) ? (row.documents as Row[]) : []).map((d) =>
      mapDocument(d, applicantId)
    ),
    reviewNotes,
    recommendation: undefined,
    declarationAccepted: Boolean(row.declaration_accepted),
    submittedAt: row.submitted_at ? str(row.submitted_at) : undefined,
    updatedAt: str(row.updated_at),
    history,
  };
}

// ---------------------------------------------------------------------------
// PATCH body builder
// ---------------------------------------------------------------------------

function text(value: string | undefined, min = 1, max = 10_000): string | undefined {
  const v = (value ?? "").trim();
  return v.length >= min && v.length <= max ? v : undefined;
}

function compact<T extends Row>(o: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined)
  ) as Partial<T>;
}

export interface LiveApplicationPatchInput {
  currentStep: number;
  personal: ApplicationPersonalInfo;
  education: ApplicationEducationInfo;
  motivation: Application["motivation"];
  experience: ApplicationExperienceInfo;
  documents: UploadedDocument[];
  declarationAccepted: boolean;
}

export function buildLiveApplicationPatch(input: LiveApplicationPatchInput) {
  const p = input.personal;
  const email = text(p.email, 3, 255);
  const g = p.guardian;
  const guardian =
    g &&
    text(g.guardianName, 2, 200) &&
    text(g.relationship, 2, 100) &&
    text(g.guardianPhone, 7, 40)
      ? compact({
          guardianName: g.guardianName.trim(),
          relationship: g.relationship.trim(),
          guardianPhone: g.guardianPhone.trim(),
          guardianEmail:
            g.guardianEmail && g.guardianEmail.includes("@")
              ? g.guardianEmail.trim()
              : undefined,
          consentGiven: Boolean(g.consentGiven),
        })
      : undefined;

  const e = input.education;
  const x = input.experience;

  return {
    currentStep: Math.max(1, Math.min(6, input.currentStep)),
    personalInfo: compact({
      firstName: text(p.firstName, 2, 120),
      lastName: text(p.lastName, 2, 120),
      email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
      phone: text(p.phone, 7, 40),
      country: text(p.country, 2, 100),
      city: text(p.city, 2, 100),
      dateOfBirth: DATE_RE.test(p.dateOfBirth ?? "") ? p.dateOfBirth : undefined,
      gender: text(p.gender, 1, 40),
      guardian,
    }),
    educationInfo: compact({
      currentLevel: e.currentLevel || undefined,
      institution: text(e.institution, 1, 200),
      yearOrLevel: text(e.yearOrLevel, 1, 80),
      fieldOfStudy: text(e.fieldOfStudy, 1, 160),
      highestQualification: text(e.highestQualification, 1, 160),
    }),
    motivation: compact({
      whyOpportunity: text(input.motivation.whyOpportunity, 1, 3000),
      whatToGain: text(input.motivation.whatToGain, 1, 3000),
      howToServe: text(input.motivation.howToServe, 1, 3000),
    }),
    experienceInfo: compact({
      leadershipRoles: text(x.leadershipRoles, 1, 2000),
      volunteering: text(x.volunteering, 1, 2000),
      skills: x.skills.slice(0, 30).map((s) => s.slice(0, 80)),
      codingExperience: x.codingExperience,
      hasDeviceAccess: x.hasDeviceAccess,
      hasInternetAccess: x.hasInternetAccess,
      preferredCohortId:
        x.preferredCohortId && UUID_RE.test(x.preferredCohortId)
          ? x.preferredCohortId
          : undefined,
      preferredMode: x.preferredMode,
      heardFrom: text(x.heardFrom, 1, 120),
    }),
    documentIds: input.documents
      .map((d) => d.id)
      .filter((id) => UUID_RE.test(id))
      .slice(0, 15),
    declarationAccepted: input.declarationAccepted,
  };
}
