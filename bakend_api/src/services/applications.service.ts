// Phase 6: Applications intake, document linking, multi-stage review, atomic enrollment & self-service.
import crypto from "node:crypto";
import {
  getPool,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import { SECURITY_CONSTANTS } from "../config/security.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type {
  AuthenticatedRequestUser,
  PermissionScope,
} from "../types/index.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { calculateAgeYears } from "../validators/auth.validator.js";
import { createCourseCohort, findCourseCohort } from "./course-cohort.js";
import { cacheService, invalidateUserSessionCache } from "./cache.service.js";
import { emailUsers, notifyUsers } from "./notifications.service.js";
import { assertRequiredCoursesDone } from "./required-courses.js";
import { realtimeService } from "./realtime.service.js";

export type ApplicationStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "information_required"
  | "accepted"
  | "waitlisted"
  | "rejected"
  | "enrolled"
  | "withdrawn";

const ALLOWED_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  draft: ["submitted", "withdrawn"],
  submitted: [
    "under_review",
    "information_required",
    "accepted",
    "waitlisted",
    "rejected",
    "withdrawn",
  ],
  under_review: [
    "information_required",
    "accepted",
    "waitlisted",
    "rejected",
    "withdrawn",
  ],
  information_required: [
    "submitted",
    "under_review",
    "accepted",
    "waitlisted",
    "rejected",
    "withdrawn",
  ],
  waitlisted: ["accepted", "rejected", "withdrawn"],
  accepted: ["enrolled", "withdrawn"],
  rejected: [],
  enrolled: [],
  withdrawn: [],
};

export interface ApplicationsServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

let customDeps: ApplicationsServiceDeps | null = null;

export function setApplicationsServiceDeps(
  deps: ApplicationsServiceDeps | null
): void {
  customDeps = deps;
}

function getDeps(): ApplicationsServiceDeps {
  if (customDeps) return customDeps;
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(client)),
  };
}

function assertTransitionAllowed(
  from: ApplicationStatus,
  to: ApplicationStatus
): void {
  const allowed = ALLOWED_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new ValidationError(
      `Invalid application status transition from '${from}' to '${to}'`
    );
  }
}

function assertReviewerProgramScope(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  programId: string
): void {
  if (scope === "all" || user.role === "admin" || user.role === "super_admin") {
    return;
  }
  if (!user.assignedProgramIds.includes(programId)) {
    throw new ForbiddenError(
      "You are not assigned to the program for this application"
    );
  }
}

function generateApplicationReference(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `APP-${year}-${suffix}`;
}

/** The parent or guardian given at sign-up, so a learner under 18 does not have to write it again. */
export async function getMyGuardian(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  const res = await query<{
    guardian_name: string;
    relationship: string;
    guardian_phone: string;
    consent_given: boolean;
  }>(
    `SELECT guardian_name, relationship, guardian_phone, consent_given
     FROM guardian_consents WHERE user_id = $1
     ORDER BY consent_given DESC, consent_date DESC NULLS LAST LIMIT 1`,
    [user.id]
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    guardianName: row.guardian_name,
    relationship: row.relationship,
    guardianPhone: row.guardian_phone,
    consentGiven: row.consent_given,
  };
}

export async function listMyApplications(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT a.id, a.reference, a.opportunity_id, o.title AS opportunity_title,
             a.program_id, p.name AS program_name, a.status, a.current_step,
             a.declaration_accepted, a.submitted_at, a.created_at, a.updated_at
      FROM applications a
      INNER JOIN opportunities o ON o.id = a.opportunity_id
      INNER JOIN programs p ON p.id = a.program_id
      WHERE a.applicant_id = $1
      ORDER BY a.updated_at DESC
    `,
    [user.id]
  );
  return res.rows;
}

export async function createApplicationDraft(
  user: AuthenticatedRequestUser,
  opportunityId: string
) {
  const { query, transaction } = getDeps();

  const oppRes = await query<{
    id: string;
    program_id: string;
    status: string;
    opens_at: string | Date | null;
    deadline: string | Date | null;
    age_min: number;
    age_max: number;
    course_meta_json: Record<string, unknown> | null;
  }>(
    "SELECT id, program_id, status, opens_at, deadline, age_min, age_max, course_meta_json FROM opportunities WHERE id = $1",
    [opportunityId]
  );
  const opp = oppRes.rows[0];
  if (!opp) {
    throw new NotFoundError("Opportunity not found");
  }
  if (opp.status !== "open" && opp.status !== "closing_soon") {
    throw new ValidationError(
      "Applications can only be started for open or closing-soon opportunities"
    );
  }

  if (opp.opens_at && new Date(opp.opens_at) > new Date()) {
    throw new ValidationError("This course is not open for applications yet.");
  }
  if (opp.deadline && new Date(opp.deadline) < new Date()) {
    throw new ValidationError("The last day to apply for this course has passed.");
  }

  // Enforce age 15-35 if user profile has date_of_birth
  const userRes = await query<{ date_of_birth: string | Date | null }>(
    "SELECT date_of_birth FROM users WHERE id = $1",
    [user.id]
  );
  const dob = userRes.rows[0]?.date_of_birth;
  if (dob) {
    const isoDob =
      dob instanceof Date ? dob.toISOString().slice(0, 10) : String(dob).slice(0, 10);
    const age = calculateAgeYears(isoDob);
    if (age < opp.age_min || age > opp.age_max) {
      throw new ValidationError(
        `Applicant age must be between ${opp.age_min} and ${opp.age_max} for this opportunity`
      );
    }
  }

  await assertRequiredCoursesDone(query, user.id, opp.course_meta_json);

  // Block duplicate active application for same opportunity
  const dupRes = await query<{ id: string }>(
    `
      SELECT id FROM applications
      WHERE applicant_id = $1
        AND opportunity_id = $2
        AND status NOT IN ('withdrawn', 'rejected')
    `,
    [user.id, opportunityId]
  );
  if (dupRes.rows.length > 0) {
    throw new ConflictError(
      "You already have an active application for this opportunity"
    );
  }

  const reference = generateApplicationReference();

  const created = await transaction(async (tx) => {
    const appRes = await tx.query<{
      id: string;
      reference: string;
      status: ApplicationStatus;
      program_id: string;
      opportunity_id: string;
    }>(
      `
        INSERT INTO applications (
          reference, applicant_id, opportunity_id, program_id, status, current_step
        )
        VALUES ($1, $2, $3, $4, 'draft', 1)
        RETURNING id, reference, status, program_id, opportunity_id
      `,
      [reference, user.id, opp.id, opp.program_id]
    );

    const row = appRes.rows[0];
    if (!row) throw new Error("Failed to create application draft");

    await tx.query(
      `
        INSERT INTO application_status_history (application_id, changed_by_id, from_status, to_status, note)
        VALUES ($1, $2, NULL, 'draft', 'Application draft created')
      `,
      [row.id, user.id]
    );

    return row;
  });

  cacheService.invalidatePrefix(`learning:student:${user.id}`);
  return created;
}

export async function getApplicationById(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  applicationId: string
) {
  const { query } = getDeps();
  const appRes = await query<{
    id: string;
    reference: string;
    applicant_id: string;
    opportunity_id: string;
    program_id: string;
    status: ApplicationStatus;
    current_step: number;
    personal_info: Record<string, unknown>;
    education_info: Record<string, unknown>;
    motivation: Record<string, unknown>;
    experience_info: Record<string, unknown>;
    recommendation: string | null;
    declaration_accepted: boolean;
    submitted_at: string | null;
    created_at: string;
    updated_at: string;
  }>("SELECT * FROM applications WHERE id = $1", [applicationId]);

  const app = appRes.rows[0];
  if (!app) {
    throw new NotFoundError("Application not found");
  }

  const isApplicantView = user.role === "applicant" || scope === "own";
  if (isApplicantView) {
    if (app.applicant_id !== user.id) {
      throw new ForbiddenError("You can only view your own applications");
    }
  } else {
    assertReviewerProgramScope(user, scope, app.program_id);
  }

  // SECURITY INVARIANT: Applicants NEVER receive internal reviewer notes (visible_to_applicant = false)
  const notesRes = isApplicantView
    ? await query(
        `
          SELECT id, author_id, author_role, note, visible_to_applicant, created_at
          FROM application_review_notes
          WHERE application_id = $1 AND visible_to_applicant = TRUE
          ORDER BY created_at ASC
        `,
        [app.id]
      )
    : await query(
        `
          SELECT id, author_id, author_role, note, visible_to_applicant, created_at
          FROM application_review_notes
          WHERE application_id = $1
          ORDER BY created_at ASC
        `,
        [app.id]
      );

  const historyRes = await query(
    `
      SELECT id, changed_by_id, from_status, to_status, note, changed_at
      FROM application_status_history
      WHERE application_id = $1
      ORDER BY changed_at ASC
    `,
    [app.id]
  );

  const docsRes = await query(
    `
      SELECT id, file_name, size_bytes, mime_type, category, upload_status, created_at
      FROM uploaded_documents
      WHERE application_id = $1
      ORDER BY created_at ASC
    `,
    [app.id]
  );

  return {
    ...app,
    // Also never expose internal coordinator recommendation to applicants
    recommendation: isApplicantView ? undefined : app.recommendation,
    reviewNotes: notesRes.rows,
    history: historyRes.rows,
    documents: docsRes.rows,
  };
}

export async function updateApplicationDraft(
  user: AuthenticatedRequestUser,
  applicationId: string,
  patch: {
    currentStep?: number;
    personalInfo?: Record<string, unknown>;
    educationInfo?: Record<string, unknown>;
    motivation?: Record<string, unknown>;
    experienceInfo?: Record<string, unknown>;
    documentIds?: string[];
    declarationAccepted?: boolean;
  }
) {
  const { query, transaction } = getDeps();
  const appRes = await query<{
    id: string;
    applicant_id: string;
    status: ApplicationStatus;
  }>("SELECT id, applicant_id, status FROM applications WHERE id = $1", [
    applicationId,
  ]);
  const app = appRes.rows[0];
  if (!app) {
    throw new NotFoundError("Application not found");
  }
  if (app.applicant_id !== user.id) {
    throw new ForbiddenError("You can only edit your own applications");
  }
  if (app.status !== "draft" && app.status !== "information_required") {
    throw new ValidationError(
      "Application can only be edited while in 'draft' or 'information_required' status"
    );
  }

  // SECURITY INVARIANT: Verify every attached document belongs to req.user.id before linking
  if (patch.documentIds && patch.documentIds.length > 0) {
    const ownedDocs = await query<{ id: string }>(
      "SELECT id FROM uploaded_documents WHERE id = ANY($1::uuid[]) AND owner_id = $2",
      [patch.documentIds, user.id]
    );
    if (ownedDocs.rows.length !== patch.documentIds.length) {
      throw new ForbiddenError(
        "One or more attached documents do not belong to you"
      );
    }
  }

  const updated = await transaction(async (tx) => {
    const res = await tx.query(
      `
        UPDATE applications
        SET current_step = COALESCE($1, current_step),
            personal_info = COALESCE($2::jsonb, personal_info),
            education_info = COALESCE($3::jsonb, education_info),
            motivation = COALESCE($4::jsonb, motivation),
            experience_info = COALESCE($5::jsonb, experience_info),
            declaration_accepted = COALESCE($6, declaration_accepted),
            updated_at = NOW()
        WHERE id = $7
        RETURNING *
      `,
      [
        patch.currentStep ?? null,
        patch.personalInfo ? JSON.stringify(patch.personalInfo) : null,
        patch.educationInfo ? JSON.stringify(patch.educationInfo) : null,
        patch.motivation ? JSON.stringify(patch.motivation) : null,
        patch.experienceInfo ? JSON.stringify(patch.experienceInfo) : null,
        patch.declarationAccepted ?? null,
        app.id,
      ]
    );

    // A paper taken off an unsent form must come off the application too, or it
    // returns on the next visit and staff read it. Once sent, papers stay.
    if (patch.documentIds && app.status === "draft") {
      await tx.query(
        `
          UPDATE uploaded_documents
          SET application_id = NULL
          WHERE application_id = $1 AND owner_id = $2
            AND NOT (id = ANY($3::uuid[]))
        `,
        [app.id, user.id, patch.documentIds]
      );
    }

    if (patch.documentIds && patch.documentIds.length > 0) {
      await tx.query(
        `
          UPDATE uploaded_documents
          SET application_id = $1
          WHERE id = ANY($2::uuid[]) AND owner_id = $3
        `,
        [app.id, patch.documentIds, user.id]
      );
    }

    return res.rows[0];
  });

  return updated;
}

/** What the applicant reads in their notifications after each decision. */
const DECISION_NEWS: Partial<Record<ApplicationStatus, { title: string; body: string }>> = {
  under_review: {
    title: "We are reading your application",
    body: "You will see our answer in your account.",
  },
  information_required: {
    title: "We need something more from you",
    body: "Open your application, add what is missing and send it again.",
  },
  accepted: {
    title: "Your application is accepted",
    body: "Well done! The Songa team will now add you to the course.",
  },
  waitlisted: {
    title: "You are on the waiting list",
    body: "The course is full now. We will tell you if a place opens.",
  },
  rejected: {
    title: "You did not get a place this time",
    body: "You can apply for another course.",
  },
};

export async function submitApplication(
  user: AuthenticatedRequestUser,
  applicationId: string
) {
  const { query, transaction } = getDeps();

  const appRes = await query<{
    id: string;
    applicant_id: string;
    program_id: string;
    status: ApplicationStatus;
    personal_info: Record<string, unknown>;
  }>("SELECT id, applicant_id, program_id, status, personal_info FROM applications WHERE id = $1", [
    applicationId,
  ]);
  const app = appRes.rows[0];
  if (!app) {
    throw new NotFoundError("Application not found");
  }
  if (app.applicant_id !== user.id) {
    throw new ForbiddenError("You can only submit your own applications");
  }
  assertTransitionAllowed(app.status, "submitted");

  // Minor safeguarding check (15-17 requires guardian consent)
  const personalDob =
    typeof app.personal_info?.dateOfBirth === "string"
      ? app.personal_info.dateOfBirth
      : null;
  // The form and the profile can differ. The younger age decides, so typing an
  // older age in the form does not remove the need for a guardian's consent.
  let dobToCheck = personalDob;
  {
    const userRes = await query<{ date_of_birth: string | Date | null }>(
      "SELECT date_of_birth FROM users WHERE id = $1",
      [user.id]
    );
    const dbDob = userRes.rows[0]?.date_of_birth;
    if (dbDob) {
      const profileDob =
        dbDob instanceof Date
          ? dbDob.toISOString().slice(0, 10)
          : String(dbDob).slice(0, 10);
      if (!dobToCheck || profileDob > dobToCheck) dobToCheck = profileDob;
    }
  }

  if (dobToCheck) {
    const age = calculateAgeYears(dobToCheck);
    if (
      Number.isNaN(age) ||
      age < SECURITY_CONSTANTS.minorMinAge ||
      age > SECURITY_CONSTANTS.programMaxAge
    ) {
      throw new ValidationError(
        `Applicant age must be between ${SECURITY_CONSTANTS.minorMinAge} and ${SECURITY_CONSTANTS.programMaxAge}`
      );
    }

    if (age <= SECURITY_CONSTANTS.minorUpperAge) {
      const personalGuardian = app.personal_info?.guardian as
        | { consentGiven?: boolean }
        | undefined;
      let hasGuardianConsent = personalGuardian?.consentGiven === true;

      if (!hasGuardianConsent) {
        const consentRes = await query<{ id: string }>(
          "SELECT id FROM guardian_consents WHERE user_id = $1 AND consent_given = TRUE LIMIT 1",
          [user.id]
        );
        hasGuardianConsent = consentRes.rows.length > 0;
      }

      if (!hasGuardianConsent) {
        throw new ValidationError(
          "Parent or guardian consent is mandatory to submit an application for ages 15–17."
        );
      }
    }
  }

  const submitted = await transaction(async (tx) => {
    const updated = await tx.query(
      `
        UPDATE applications
        SET status = 'submitted',
            declaration_accepted = TRUE,
            submitted_at = NOW(),
            updated_at = NOW()
        WHERE id = $1
        RETURNING id, reference, status, submitted_at
      `,
      [app.id]
    );

    await tx.query(
      `
        INSERT INTO application_status_history (application_id, changed_by_id, from_status, to_status, note)
        VALUES ($1, $2, $3, 'submitted', 'Application submitted by applicant')
      `,
      [app.id, user.id, app.status]
    );

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'application_submitted', 'applications', $2, 'Applicant submitted application', 'success')
      `,
      [user.id, app.id]
    );

    // Tell the program's manager and coordinators there is something to review
    const reviewers = await tx.query<{ id: string; role: string }>(
      `
        SELECT DISTINCT u.id, u.role
        FROM program_staff_assignments psa
        INNER JOIN users u ON u.id = psa.user_id
        WHERE psa.program_id = $1
          AND u.status = 'active'
          AND u.role IN ('manager', 'coordinator')
      `,
      [app.program_id]
    );
    const resubmitted = app.status === "information_required";
    const reference = String(updated.rows[0]?.reference ?? "");
    for (const reviewer of reviewers.rows) {
      await tx.query(
        `
          INSERT INTO notifications (user_id, title, body, category, link)
          VALUES ($1, $2, $3, 'Application', $4)
        `,
        [
          reviewer.id,
          resubmitted ? "Application updated" : "New application received",
          resubmitted
            ? `Application ${reference} was sent back with the information you asked for.`
            : `Application ${reference} is waiting for your review.`,
          `/${reviewer.role}/applications/${app.id}`,
        ]
      );
    }

    return {
      row: updated.rows[0],
      reviewerIds: reviewers.rows.map((r) => r.id),
    };
  });

  realtimeService.broadcastInvalidation({
    rooms: [`user:${user.id}`, `program:${app.program_id}`, "role:coordinator", "role:admin"],
    entity: "applications",
    scope: "program",
    ids: [app.id],
    domainEvent: SOCKET_EVENTS.APPLICATION_UPDATED,
  });
  if (submitted.reviewerIds.length > 0) {
    realtimeService.broadcastInvalidation({
      rooms: submitted.reviewerIds.map((id) => `user:${id}`),
      entity: "notifications",
      scope: "user",
      ids: submitted.reviewerIds,
    });
  }

  return submitted.row;
}

/**
 * Records that a reviewer opened a minor's hidden contact details. The screen
 * only shows the details once this has been saved.
 */
export async function recordMinorDataReveal(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: { applicationId?: string; participantId?: string }
) {
  const { query } = getDeps();
  let targetId: string;
  let module: string;

  if (input.applicationId) {
    const res = await query<{ program_id: string }>(
      "SELECT id, program_id FROM applications WHERE id = $1",
      [input.applicationId]
    );
    const app = res.rows[0];
    if (!app) throw new NotFoundError("Application not found");
    assertReviewerProgramScope(user, scope, app.program_id);
    targetId = input.applicationId;
    module = "applications";
  } else {
    const participantId = String(input.participantId);
    const res = await query<{ program_id: string }>(
      `
        SELECT DISTINCT pa.program_id
        FROM enrollments e
        INNER JOIN cohorts c ON c.id = e.cohort_id
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        WHERE e.participant_id = $1
      `,
      [participantId]
    );
    if (res.rows.length === 0) throw new NotFoundError("Participant not found");
    const seesAll =
      scope === "all" || user.role === "admin" || user.role === "super_admin";
    if (
      !seesAll &&
      !res.rows.some((r) => user.assignedProgramIds.includes(r.program_id))
    ) {
      throw new ForbiddenError(
        "You are not assigned to a program this participant is in"
      );
    }
    targetId = participantId;
    module = "participants";
  }

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'reveal_minor_data', $2, $3, 'Viewed the date of birth and phone number of a minor', 'success')
    `,
    [user.id, module, targetId]
  );
  return { recorded: true };
}

export async function withdrawApplication(
  user: AuthenticatedRequestUser,
  applicationId: string,
  reason?: string
) {
  const { query, transaction } = getDeps();
  const appRes = await query<{
    id: string;
    applicant_id: string;
    program_id: string;
    status: ApplicationStatus;
  }>("SELECT id, applicant_id, program_id, status FROM applications WHERE id = $1", [
    applicationId,
  ]);
  const app = appRes.rows[0];
  if (!app) {
    throw new NotFoundError("Application not found");
  }
  if (app.applicant_id !== user.id) {
    throw new ForbiddenError("You can only withdraw your own applications");
  }
  assertTransitionAllowed(app.status, "withdrawn");

  await transaction(async (tx) => {
    await tx.query(
      "UPDATE applications SET status = 'withdrawn', updated_at = NOW() WHERE id = $1",
      [app.id]
    );
    await tx.query(
      `
        INSERT INTO application_status_history (application_id, changed_by_id, from_status, to_status, note)
        VALUES ($1, $2, $3, 'withdrawn', $4)
      `,
      [app.id, user.id, app.status, reason ?? "Withdrawn by applicant"]
    );
    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'application_withdrawn', 'applications', $2, 'Applicant withdrew application', 'success')
      `,
      [user.id, app.id]
    );
  });

  realtimeService.broadcastInvalidation({
    rooms: [`user:${user.id}`, `program:${app.program_id}`],
    entity: "applications",
    scope: "program",
    ids: [app.id],
    domainEvent: SOCKET_EVENTS.APPLICATION_UPDATED,
  });

  return { id: app.id, status: "withdrawn" as const };
}

export async function listApplicationsForReview(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  filters: {
    page: number;
    pageSize: number;
    status?: string;
    programId?: string;
    opportunityId?: string;
    search?: string;
  }
) {
  const { query } = getDeps();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (scope === "assigned") {
    if (user.assignedProgramIds.length === 0) {
      return { items: [], page: filters.page, pageSize: filters.pageSize };
    }
    params.push(user.assignedProgramIds);
    conditions.push(`a.program_id = ANY($${params.length}::uuid[])`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`a.status = $${params.length}`);
  }
  if (filters.programId) {
    params.push(filters.programId);
    conditions.push(`a.program_id = $${params.length}`);
  }
  if (filters.opportunityId) {
    params.push(filters.opportunityId);
    conditions.push(`a.opportunity_id = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    conditions.push(
      `(a.reference ILIKE $${params.length} OR u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const offset = (filters.page - 1) * filters.pageSize;
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const res = await query(
    `
      SELECT a.id, a.reference, a.applicant_id, u.first_name, u.last_name, u.email,
             a.opportunity_id, a.program_id, a.status, a.recommendation,
             a.submitted_at, a.updated_at
      FROM applications a
      INNER JOIN users u ON u.id = a.applicant_id
      ${whereClause}
      ORDER BY a.updated_at DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `,
    [...params, filters.pageSize, offset]
  );

  return {
    items: res.rows,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

export async function addReviewNote(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  applicationId: string,
  input: { note: string; visibleToApplicant: boolean }
) {
  const { query } = getDeps();
  const appRes = await query<{ id: string; program_id: string }>(
    "SELECT id, program_id FROM applications WHERE id = $1",
    [applicationId]
  );
  const app = appRes.rows[0];
  if (!app) throw new NotFoundError("Application not found");
  assertReviewerProgramScope(user, scope, app.program_id);

  const inserted = await query(
    `
      INSERT INTO application_review_notes (
        application_id, author_id, author_role, note, visible_to_applicant
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, application_id, author_id, author_role, note, visible_to_applicant, created_at
    `,
    [app.id, user.id, user.role, input.note, input.visibleToApplicant]
  );

  return inserted.rows[0];
}

export async function recommendApplication(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  applicationId: string,
  input: { recommendation: "accept" | "reject" | "waitlist"; reason: string }
) {
  const { query, transaction } = getDeps();
  const appRes = await query<{
    id: string;
    program_id: string;
    status: ApplicationStatus;
  }>("SELECT id, program_id, status FROM applications WHERE id = $1", [
    applicationId,
  ]);
  const app = appRes.rows[0];
  if (!app) throw new NotFoundError("Application not found");
  assertReviewerProgramScope(user, scope, app.program_id);

  const nextStatus: ApplicationStatus =
    app.status === "submitted" ? "under_review" : app.status;
  if (nextStatus !== app.status) {
    assertTransitionAllowed(app.status, nextStatus);
  }

  const managerIds = await transaction(async (tx) => {
    await tx.query(
      `
        UPDATE applications
        SET recommendation = $1,
            status = $2,
            updated_at = NOW()
        WHERE id = $3
      `,
      [input.recommendation, nextStatus, app.id]
    );

    await tx.query(
      `
        INSERT INTO application_review_notes (
          application_id, author_id, author_role, note, visible_to_applicant
        )
        VALUES ($1, $2, $3, $4, FALSE)
      `,
      [app.id, user.id, user.role, `Recommendation (${input.recommendation}): ${input.reason}`]
    );

    if (nextStatus !== app.status) {
      await tx.query(
        `
          INSERT INTO application_status_history (application_id, changed_by_id, from_status, to_status, note)
          VALUES ($1, $2, $3, $4, $5)
        `,
        [app.id, user.id, app.status, nextStatus, input.reason]
      );
    }

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'application_recommended', 'applications', $2, $3, 'success')
      `,
      [user.id, app.id, `Set recommendation=${input.recommendation}`]
    );

    const alerted = await tx.query<{ user_id: string }>(
      `
        INSERT INTO notifications (user_id, title, body, category, link)
        SELECT u.id, $2, $3, 'Application', $4
        FROM program_staff_assignments psa
        INNER JOIN users u ON u.id = psa.user_id
        WHERE psa.program_id = $1 AND u.role = 'manager' AND u.status = 'active' AND u.id <> $5
        RETURNING user_id
      `,
      [
        app.program_id,
        "A coordinator sent a recommendation",
        `They recommend to ${input.recommendation} this applicant: ${input.reason.slice(0, 200)}`,
        `/manager/applications/${app.id}`,
        user.id,
      ]
    );
    return alerted.rows.map((r) => r.user_id);
  });

  if (managerIds.length > 0) {
    realtimeService.emitToRooms(
      managerIds.map((id) => `user:${id}`),
      SOCKET_EVENTS.NOTIFICATION_NEW,
      { category: "Application", applicationId: app.id }
    );
  }

  realtimeService.broadcastInvalidation({
    rooms: [`program:${app.program_id}`, "role:manager", "role:admin"],
    entity: "applications",
    scope: "program",
    ids: [app.id],
    domainEvent: SOCKET_EVENTS.APPLICATION_UPDATED,
  });

  return { id: app.id, recommendation: input.recommendation, status: nextStatus };
}

export async function applyApplicationDecision(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  applicationId: string,
  input: {
    status: "under_review" | "information_required" | "accepted" | "waitlisted" | "rejected";
    note?: string;
  }
) {
  const { query, transaction } = getDeps();

  // Coordinators can move an application along; the final answer needs the platform setting
  const isFinalDecision = ["accepted", "rejected", "waitlisted"].includes(input.status);
  if (user.role === "coordinator" && isFinalDecision) {
    const settingsRes = await query<{
      coordinators_can_approve_applications: boolean;
    }>(
      "SELECT coordinators_can_approve_applications FROM platform_settings WHERE id = 'default'"
    );
    const allowed =
      settingsRes.rows[0]?.coordinators_can_approve_applications === true;
    if (!allowed) {
      throw new ForbiddenError(
        "Only a manager can make the final decision. Open the application and send your recommendation instead."
      );
    }
  }

  const appRes = await query<{
    id: string;
    applicant_id: string;
    program_id: string;
    status: ApplicationStatus;
  }>("SELECT id, applicant_id, program_id, status FROM applications WHERE id = $1", [
    applicationId,
  ]);
  const app = appRes.rows[0];
  if (!app) throw new NotFoundError("Application not found");
  assertReviewerProgramScope(user, scope, app.program_id);
  assertTransitionAllowed(app.status, input.status);

  await transaction(async (tx) => {
    await tx.query(
      "UPDATE applications SET status = $1, updated_at = NOW() WHERE id = $2",
      [input.status, app.id]
    );

    await tx.query(
      `
        INSERT INTO application_status_history (application_id, changed_by_id, from_status, to_status, note)
        VALUES ($1, $2, $3, $4, $5)
      `,
      [app.id, user.id, app.status, input.status, input.note ?? null]
    );

    await tx.query(
      `
        INSERT INTO notifications (user_id, title, body, category, link)
        VALUES ($1, $2, $3, 'Application', $4)
      `,
      [
        app.applicant_id,
        DECISION_NEWS[input.status]?.title ?? "News about your application",
        input.note || DECISION_NEWS[input.status]?.body || "Open your application to see it.",
        `/applicant/applications/${app.id}`,
      ]
    );

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'application_decision', 'applications', $2, $3, 'success')
      `,
      [user.id, app.id, `Changed application status ${app.status} -> ${input.status}`]
    );
  });

  realtimeService.broadcastInvalidation({
    rooms: [`user:${app.applicant_id}`, `program:${app.program_id}`],
    entity: "applications",
    scope: "user",
    ids: [app.id],
    domainEvent: SOCKET_EVENTS.APPLICATION_UPDATED,
  });
  realtimeService.emitToRooms(
    [`user:${app.applicant_id}`],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    { category: "Application", applicationId: app.id, status: input.status }
  );

  emailUsers(getDeps().query, [app.applicant_id], {
    title: "News about your application",
    body: `Your application is now: ${input.status.replace(/_/g, " ")}. Open it to read the details.`,
    link: `/applicant/applications/${app.id}`,
  });

  return { id: app.id, status: input.status };
}

async function courseClassId(
  tx: Pick<QueryExecutor, "query">,
  courseId: string,
  applicantId: string
): Promise<string> {
  // Locking the course stops two people from creating its class at the same time.
  const courseRes = await tx.query<{
    id: string;
    title: string;
    activity_id: string;
    location: string | null;
    course_meta_json: Record<string, unknown> | null;
  }>(
    `SELECT id, title, activity_id, location, course_meta_json
     FROM opportunities WHERE id = $1 FOR UPDATE`,
    [courseId]
  );
  const course = courseRes.rows[0];
  if (!course) throw new NotFoundError("Course not found");
  const cohort =
    (await findCourseCohort(tx, course.id, applicantId)) ?? (await createCourseCohort(tx, course));
  return cohort.id;
}

export async function enrollAcceptedApplicant(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  applicationId: string,
  /** Without a class, the applicant joins the course's own class. */
  cohortId?: string
) {
  const { transaction } = getDeps();

  const result = await transaction(async (tx) => {
    const appRes = await tx.query<{
      id: string;
      applicant_id: string;
      program_id: string;
      opportunity_id: string;
      status: ApplicationStatus;
    }>(
      "SELECT id, applicant_id, program_id, opportunity_id, status FROM applications WHERE id = $1 FOR UPDATE",
      [applicationId]
    );
    const app = appRes.rows[0];
    if (!app) throw new NotFoundError("Application not found");
    assertReviewerProgramScope(user, scope, app.program_id);
    assertTransitionAllowed(app.status, "enrolled");

    const cohortRes = await tx.query<{ id: string; capacity: number; program_id: string }>(
      `SELECT c.id, c.capacity, pa.program_id
       FROM cohorts c
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE c.id = $1
       FOR UPDATE OF c`,
      [cohortId ?? (await courseClassId(tx, app.opportunity_id, app.applicant_id))]
    );
    const cohort = cohortRes.rows[0];
    if (!cohort) throw new NotFoundError("Target cohort not found");
    if (cohort.program_id !== app.program_id) {
      throw new ValidationError("This class belongs to another program.");
    }

    const countRes = await tx.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM enrollments WHERE cohort_id = $1 AND status = 'active'",
      [cohort.id]
    );
    const activeCount = Number(countRes.rows[0]?.count ?? 0);
    if (activeCount >= Number(cohort.capacity)) {
      throw new ConflictError("Target cohort has reached maximum capacity");
    }

    const enrollRes = await tx.query<{ id: string }>(
      `
        INSERT INTO enrollments (participant_id, cohort_id, status, progress_percent)
        VALUES ($1, $2, 'active', 0)
        ON CONFLICT (participant_id, cohort_id) DO UPDATE SET status = 'active', updated_at = NOW()
        WHERE enrollments.status = 'withdrawn'
        RETURNING id
      `,
      [app.applicant_id, cohort.id]
    );
    if (!enrollRes.rows[0]) throw new ConflictError("This learner is already in the class.");

    await tx.query(
      "UPDATE applications SET status = 'enrolled', updated_at = NOW() WHERE id = $1",
      [app.id]
    );

    // Promote user role applicant -> participant if still applicant
    await tx.query(
      `
        UPDATE users
        SET role = 'participant', updated_at = NOW()
        WHERE id = $1 AND role = 'applicant'
      `,
      [app.applicant_id]
    );

    await tx.query(
      `
        INSERT INTO application_status_history (application_id, changed_by_id, from_status, to_status, note)
        VALUES ($1, $2, $3, 'enrolled', $4)
      `,
      [app.id, user.id, app.status, `Enrolled into cohort ${cohort.id}`]
    );

    await tx.query(
      `
        INSERT INTO notifications (user_id, title, body, category, link)
        VALUES ($1, 'You are in!', 'Your place is confirmed. Open My Courses to start learning.', 'Training', '/applicant/my-courses')
      `,
      [app.applicant_id]
    );

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'applicant_enrolled', 'applications', $2, $3, 'success')
      `,
      [user.id, app.id, `Enrolled applicant into cohort ${cohort.id}`]
    );

    return {
      enrollmentId: enrollRes.rows[0]?.id,
      applicationId: app.id,
      applicantId: app.applicant_id,
      cohortId: cohort.id,
      status: "enrolled" as const,
    };
  });
  // The applicant may have become a participant.
  invalidateUserSessionCache(result.applicantId);
  emailUsers(getDeps().query, [result.applicantId], {
    title: "You are in!",
    body: "Your place is confirmed. Open My Courses to start learning.",
    link: "/applicant/my-courses",
  });

  realtimeService.joinCohortRoom(result.applicantId, result.cohortId);
  realtimeService.broadcastInvalidation({
    rooms: [`user:${result.applicantId}`, `cohort:${result.cohortId}`],
    entity: "applications",
    scope: "cohort",
    ids: [result.applicationId],
    domainEvent: SOCKET_EVENTS.APPLICATION_UPDATED,
  });
  realtimeService.broadcastInvalidation({
    rooms: [`user:${result.applicantId}`, `cohort:${result.cohortId}`],
    entity: "learning",
    scope: "cohort",
    ids: [result.cohortId],
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return result;
}

// ============================================================================
// APPLICANT SELF-SERVICE PROFILE, NOTIFICATIONS & SUPPORT
// ============================================================================

export async function getOwnProfile(userId: string) {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT id, first_name, last_name, email, phone, country, date_of_birth,
             role, status, education_level, school_or_institution, bio, avatar_url, created_at,
             (SELECT MAX(al.created_at) FROM audit_logs al
              WHERE al.user_id = users.id
                AND al.action = 'account_deletion_requested'
                AND al.created_at > NOW() - INTERVAL '30 days') AS deletion_requested_at
      FROM users
      WHERE id = $1
    `,
    [userId]
  );
  const row = res.rows[0];
  if (!row) throw new NotFoundError("User profile not found");
  return row;
}

export async function updateOwnProfile(
  userId: string,
  patch: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    country?: string;
    educationLevel?: string;
    schoolOrInstitution?: string;
    bio?: string;
    avatarUrl?: string;
  }
) {
  const { query } = getDeps();
  const res = await query(
    `
      UPDATE users
      SET first_name = COALESCE($1, first_name),
          last_name = COALESCE($2, last_name),
          phone = COALESCE($3, phone),
          country = COALESCE($4, country),
          education_level = COALESCE($5, education_level),
          school_or_institution = COALESCE($6, school_or_institution),
          bio = COALESCE($7, bio),
          avatar_url = NULLIF(COALESCE($8, avatar_url), ''),
          updated_at = NOW()
      WHERE id = $9
      RETURNING id, first_name, last_name, email, phone, country, role, status,
                education_level, school_or_institution, bio, avatar_url, updated_at
    `,
    [
      patch.firstName ?? null,
      patch.lastName ?? null,
      patch.phone ?? null,
      patch.country ?? null,
      patch.educationLevel ?? null,
      patch.schoolOrInstitution ?? null,
      patch.bio ?? null,
      patch.avatarUrl ?? null,
      userId,
    ]
  );
  cacheService.invalidatePrefix("coordinator:");
  return res.rows[0];
}

/** Tells the administrators that someone wants their account deleted. The account itself is not changed. */
export async function requestAccountDeletion(userId: string) {
  const { query } = getDeps();
  const userRes = await query<{
    first_name: string;
    last_name: string;
    email: string;
    requested_at: string | Date | null;
  }>(
    `
      SELECT first_name, last_name, email,
             (SELECT MAX(al.created_at) FROM audit_logs al
              WHERE al.user_id = users.id
                AND al.action = 'account_deletion_requested'
                AND al.created_at > NOW() - INTERVAL '30 days') AS requested_at
      FROM users
      WHERE id = $1
    `,
    [userId]
  );
  const person = userRes.rows[0];
  if (!person) throw new NotFoundError("User not found");
  if (person.requested_at) {
    return {
      requestedAt: new Date(person.requested_at).toISOString(),
      alreadyRequested: true,
    };
  }

  const name = `${person.first_name} ${person.last_name}`.trim();
  const logRes = await query<{ created_at: string | Date }>(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'account_deletion_requested', 'users', $2, $3, 'success')
      RETURNING created_at
    `,
    [userId, userId, `${name} asked for their account to be deleted`]
  );

  const adminRes = await query<{ id: string; role: string }>(
    "SELECT id, role::text AS role FROM users WHERE role IN ('admin', 'super_admin') AND status = 'active'"
  );
  for (const [role, link] of [
    ["admin", "/admin/users"],
    ["super_admin", "/super-admin/users"],
  ] as const) {
    await notifyUsers(
      query,
      adminRes.rows.filter((r) => r.role === role).map((r) => r.id),
      {
        title: "Account deletion request",
        body: `${name} (${person.email}) asked for their account to be deleted.`,
        category: "Account",
        link,
      }
    );
  }

  return {
    requestedAt: new Date(logRes.rows[0]?.created_at ?? Date.now()).toISOString(),
    alreadyRequested: false,
  };
}

export async function changeOwnPassword(
  userId: string,
  currentSessionId: string,
  currentPassword: string,
  newPassword: string
) {
  const { query, transaction } = getDeps();
  const res = await query<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE id = $1",
    [userId]
  );
  const row = res.rows[0];
  if (!row) throw new NotFoundError("User not found");

  const valid = await verifyPassword(row.password_hash, currentPassword);
  if (!valid) {
    throw new UnauthorizedError("Current password is incorrect");
  }

  const nextHash = await hashPassword(newPassword);
  await transaction(async (tx) => {
    await tx.query(
      "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
      [nextHash, userId]
    );
    // Sign out every other device; the session making this change stays signed in.
    await tx.query(
      "UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL",
      [userId, currentSessionId]
    );
    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'password_changed', 'auth', $2, 'User changed own password; other sessions revoked', 'success')
      `,
      [userId, userId]
    );
  });
  invalidateUserSessionCache(userId);

  return { ok: true };
}

const DEFAULT_NOTIFICATION_PREFS = {
  Application: true,
  Training: true,
  Event: true,
  System: true,
  Message: true,
  Finance: true,
};

export async function getOwnSettings(
  userId: string,
  assignedProgramIds: string[] = []
) {
  const { query } = getDeps();

  const [prefRes, sessionsRes, userRes, programsRes] = await Promise.all([
    query<{
      notification_preferences: Record<string, boolean>;
      compact_tables: boolean;
      reduced_motion: boolean;
      email_digest_enabled: boolean;
      theme_mode: string | null;
      updated_at: string;
    }>(
      `SELECT notification_preferences, compact_tables, reduced_motion, email_digest_enabled, theme_mode, updated_at
       FROM user_preferences WHERE user_id = $1`,
      [userId]
    ),
    query<{
      id: string;
      ip_address: string | null;
      user_agent: string | null;
      remember_me: boolean;
      created_at: string;
      expires_at: string;
    }>(
      `SELECT id, ip_address, user_agent, remember_me, created_at, expires_at
       FROM user_sessions
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 10`,
      [userId]
    ),
    query<{
      email: string;
      role: string;
      status: string;
      last_login_at: string | null;
    }>(
      "SELECT email, role::text AS role, status::text AS status, last_login_at FROM users WHERE id = $1",
      [userId]
    ),
    assignedProgramIds.length > 0
      ? query<{ id: string; name: string }>(
          "SELECT id, name FROM programs WHERE id = ANY($1::uuid[]) ORDER BY name ASC",
          [assignedProgramIds]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const pref = prefRes.rows[0];
  const account = userRes.rows[0];

  return {
    preferences: {
      notificationPreferences: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(pref?.notification_preferences ?? {}),
      },
      compactTables: Boolean(pref?.compact_tables ?? false),
      reducedMotion: Boolean(pref?.reduced_motion ?? false),
      emailDigestEnabled: Boolean(pref?.email_digest_enabled ?? true),
      themeMode: pref?.theme_mode === "dark" ? ("dark" as const) : ("light" as const),
      updatedAt: pref?.updated_at ?? null,
    },
    activeSessions: sessionsRes.rows.map((s) => ({
      id: s.id,
      ipAddress: s.ip_address ?? "Unknown IP",
      userAgent: s.user_agent ?? "Web browser",
      rememberMe: Boolean(s.remember_me),
      createdAt: s.created_at,
      expiresAt: s.expires_at,
    })),
    account: {
      email: account?.email ?? "",
      role: account?.role ?? "",
      status: account?.status ?? "active",
      lastLoginAt: account?.last_login_at ?? null,
      assignedPrograms: programsRes.rows,
    },
  };
}

export async function updateOwnSettings(
  userId: string,
  patch: {
    notificationPreferences?: Partial<typeof DEFAULT_NOTIFICATION_PREFS>;
    compactTables?: boolean;
    reducedMotion?: boolean;
    emailDigestEnabled?: boolean;
    themeMode?: "light" | "dark";
  }
) {
  const { query } = getDeps();

  const existing = await query<{
    notification_preferences: Record<string, boolean>;
    compact_tables: boolean;
    reduced_motion: boolean;
    email_digest_enabled: boolean;
    theme_mode: string | null;
  }>(
    `SELECT notification_preferences, compact_tables, reduced_motion, email_digest_enabled, theme_mode
     FROM user_preferences WHERE user_id = $1`,
    [userId]
  );

  const cur = existing.rows[0];
  const mergedNotifs = {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...(cur?.notification_preferences ?? {}),
    ...(patch.notificationPreferences ?? {}),
  };
  const compactTables =
    patch.compactTables !== undefined
      ? patch.compactTables
      : Boolean(cur?.compact_tables ?? false);
  const reducedMotion =
    patch.reducedMotion !== undefined
      ? patch.reducedMotion
      : Boolean(cur?.reduced_motion ?? false);
  const emailDigestEnabled =
    patch.emailDigestEnabled !== undefined
      ? patch.emailDigestEnabled
      : Boolean(cur?.email_digest_enabled ?? true);
  const themeMode: "light" | "dark" =
    patch.themeMode !== undefined
      ? patch.themeMode
      : cur?.theme_mode === "dark"
        ? "dark"
        : "light";

  const saved = await query<{
    notification_preferences: Record<string, boolean>;
    compact_tables: boolean;
    reduced_motion: boolean;
    email_digest_enabled: boolean;
    theme_mode: string;
    updated_at: string;
  }>(
    `
      INSERT INTO user_preferences (
        user_id, notification_preferences, compact_tables, reduced_motion, email_digest_enabled, theme_mode, updated_at
      )
      VALUES ($1, $2::jsonb, $3, $4, $5, $6, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        notification_preferences = EXCLUDED.notification_preferences,
        compact_tables = EXCLUDED.compact_tables,
        reduced_motion = EXCLUDED.reduced_motion,
        email_digest_enabled = EXCLUDED.email_digest_enabled,
        theme_mode = EXCLUDED.theme_mode,
        updated_at = NOW()
      RETURNING notification_preferences, compact_tables, reduced_motion, email_digest_enabled, theme_mode, updated_at
    `,
    [
      userId,
      JSON.stringify(mergedNotifs),
      compactTables,
      reducedMotion,
      emailDigestEnabled,
      themeMode,
    ]
  );

  await query(
    `INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
     VALUES ($1::uuid, 'settings_updated', 'users', $2, 'Updated notification and display preferences', 'success')`,
    [userId, userId]
  );

  const row = saved.rows[0];
  return {
    notificationPreferences: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(row?.notification_preferences ?? mergedNotifs),
    },
    compactTables: Boolean(row?.compact_tables ?? compactTables),
    reducedMotion: Boolean(row?.reduced_motion ?? reducedMotion),
    emailDigestEnabled: Boolean(row?.email_digest_enabled ?? emailDigestEnabled),
    themeMode: (row?.theme_mode ?? themeMode) === "dark" ? ("dark" as const) : ("light" as const),
    updatedAt: row?.updated_at ?? new Date().toISOString(),
  };
}

export async function listOwnNotifications(userId: string) {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT id, title, body, category, read_at, link, created_at
      FROM notifications
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 100
    `,
    [userId]
  );
  return res.rows;
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
) {
  const { query } = getDeps();
  const res = await query(
    `
      UPDATE notifications
      SET read_at = NOW()
      WHERE id = $1 AND user_id = $2
      RETURNING id, read_at
    `,
    [notificationId, userId]
  );
  if (res.rows.length === 0) {
    throw new NotFoundError("Notification not found");
  }
  cacheService.invalidatePrefix("coordinator:");
  return res.rows[0];
}

export async function markAllNotificationsRead(userId: string) {
  const { query } = getDeps();
  await query(
    "UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL",
    [userId]
  );
  return { markedAllRead: true };
}

const DEACTIVATION_SUBJECT = "Account deactivation request";

/**
 * Records a request to deactivate the signed-in account in the administrators'
 * message inbox and alerts them. An administrator makes the actual change.
 */
export async function requestAccountDeactivation(user: AuthenticatedRequestUser) {
  const { query, transaction } = getDeps();
  const userRes = await query<{ first_name: string; last_name: string; phone: string | null }>(
    "SELECT first_name, last_name, phone FROM users WHERE id = $1",
    [user.id]
  );
  const person = userRes.rows[0];
  if (!person) throw new NotFoundError("Account not found");
  const fullName = `${person.first_name} ${person.last_name}`;

  const result = await transaction(async (tx) => {
    // Lock the account row so two quick clicks cannot record two requests
    await tx.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [user.id]);
    const open = await tx.query<{ id: string }>(
      `
        SELECT id FROM contact_messages
        WHERE email = $1 AND subject = $2 AND topic = 'Support' AND status = 'new'
          AND created_at > NOW() - INTERVAL '1 day'
        LIMIT 1
      `,
      [user.email, DEACTIVATION_SUBJECT]
    );
    if (open.rows[0]) return { requestId: open.rows[0].id, adminIds: [] as string[] };

    const saved = await tx.query<{ id: string }>(
      `
        INSERT INTO contact_messages (name, email, phone, subject, message, topic, status)
        VALUES ($1, $2, $3, $4, $5, 'Support', 'new')
        RETURNING id
      `,
      [
        fullName,
        user.email,
        person.phone,
        DEACTIVATION_SUBJECT,
        `${fullName} (${user.email}) asked for their account to be deactivated. To do this, open Users, find the account and choose Deactivate.`,
      ]
    );
    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'deactivation_requested', 'users', $2, 'Asked for their account to be deactivated', 'success')
      `,
      [user.id, user.id]
    );
    const admins = await tx.query<{ id: string; role: string }>(
      `
        SELECT id, role FROM users
        WHERE role IN ('admin', 'super_admin') AND status = 'active' AND id <> $1
      `,
      [user.id]
    );
    for (const admin of admins.rows) {
      await tx.query(
        `
          INSERT INTO notifications (user_id, title, body, category, link)
          VALUES ($1, $2, $3, 'System', $4)
        `,
        [
          admin.id,
          DEACTIVATION_SUBJECT,
          `${fullName} (${user.email}) asked for their account to be deactivated.`,
          admin.role === "super_admin" ? "/super-admin/users" : "/admin/users",
        ]
      );
    }
    return { requestId: saved.rows[0]?.id, adminIds: admins.rows.map((a) => a.id) };
  });

  if (result.adminIds.length > 0) {
    realtimeService.broadcastInvalidation({
      rooms: result.adminIds.map((id) => `user:${id}`),
      entity: "notifications",
      scope: "user",
      ids: result.adminIds,
    });
  }
  return { requestId: result.requestId, status: "requested" as const };
}
