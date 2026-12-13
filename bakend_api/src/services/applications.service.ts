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
  ValidationError,
} from "../utils/errors.js";
import { calculateAgeYears } from "../validators/auth.validator.js";
import {
  sendApplicationAcceptedEmail,
  type EmailDispatchResult,
} from "./email.service.js";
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
    age_min: number;
    age_max: number;
  }>(
    "SELECT id, program_id, status, age_min, age_max FROM opportunities WHERE id = $1",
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
  let dobToCheck = personalDob;
  if (!dobToCheck) {
    const userRes = await query<{ date_of_birth: string | Date | null }>(
      "SELECT date_of_birth FROM users WHERE id = $1",
      [user.id]
    );
    const dbDob = userRes.rows[0]?.date_of_birth;
    if (dbDob) {
      dobToCheck =
        dbDob instanceof Date
          ? dbDob.toISOString().slice(0, 10)
          : String(dbDob).slice(0, 10);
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

    return updated.rows[0];
  });

  realtimeService.broadcastInvalidation({
    rooms: [`user:${user.id}`, `program:${app.program_id}`, "role:coordinator", "role:admin"],
    entity: "applications",
    scope: "program",
    ids: [app.id],
    domainEvent: SOCKET_EVENTS.APPLICATION_UPDATED,
  });

  return submitted;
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
             u.phone, u.country,
             a.opportunity_id, o.title AS opportunity_title, o.slug AS opportunity_slug,
             o.category AS opportunity_category,
             a.program_id, p.name AS program_name, p.short_name AS program_short_name,
             a.status, a.recommendation,
             a.personal_info, a.education_info, a.motivation, a.experience_info,
             a.submitted_at, a.created_at, a.updated_at
      FROM applications a
      INNER JOIN users u ON u.id = a.applicant_id
      INNER JOIN opportunities o ON o.id = a.opportunity_id
      INNER JOIN programs p ON p.id = a.program_id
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

  await transaction(async (tx) => {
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
  });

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

  // Enforce platform_settings.coordinators_can_approve_applications flag
  if (user.role === "coordinator") {
    const settingsRes = await query<{
      coordinators_can_approve_applications: boolean;
    }>(
      "SELECT coordinators_can_approve_applications FROM platform_settings WHERE id = 'default'"
    );
    const allowed =
      settingsRes.rows[0]?.coordinators_can_approve_applications === true;
    if (!allowed) {
      throw new ForbiddenError(
        "Coordinators are not permitted to make final application decisions under current platform settings"
      );
    }
  }

  const appRes = await query<{
    id: string;
    reference: string;
    applicant_id: string;
    program_id: string;
    opportunity_id: string;
    status: ApplicationStatus;
  }>(
    "SELECT id, reference, applicant_id, program_id, opportunity_id, status FROM applications WHERE id = $1",
    [applicationId]
  );
  const app = appRes.rows[0];
  if (!app) throw new NotFoundError("Application not found");
  assertReviewerProgramScope(user, scope, app.program_id);
  assertTransitionAllowed(app.status, input.status);

  // Fetch applicant + course details for acceptance email & notification deep-link
  let applicantEmail = "";
  let applicantFirstName = "Scholar";
  let courseTitle = "your Songa course";
  let courseSlug = "";
  let programName = "Songa Scholars Foundation";
  if (input.status === "accepted") {
    const metaRes = await query<{
      email: string;
      first_name: string;
      course_title: string;
      course_slug: string;
      program_name: string;
    }>(
      `
        SELECT u.email, u.first_name, o.title AS course_title, o.slug AS course_slug,
               p.name AS program_name
        FROM users u
        JOIN opportunities o ON o.id = $2
        JOIN programs p ON p.id = $3
        WHERE u.id = $1
      `,
      [app.applicant_id, app.opportunity_id, app.program_id]
    );
    const meta = metaRes.rows[0];
    if (meta) {
      applicantEmail = meta.email;
      applicantFirstName = meta.first_name || "Scholar";
      courseTitle = meta.course_title;
      courseSlug = meta.course_slug;
      programName = meta.program_name;
    }
  }

  const notificationLink =
    input.status === "accepted" && courseSlug
      ? `/applicant/courses/${courseSlug}`
      : `/applicant/applications/${app.id}`;

  const notificationTitle =
    input.status === "accepted"
      ? `Accepted! You can now start "${courseTitle}"`
      : `Application status updated: ${input.status.replace(/_/g, " ")}`;

  const notificationBody =
    input.status === "accepted"
      ? input.note?.trim() ||
        `Congratulations! Your application for "${courseTitle}" has been accepted. You are now allowed to start studying online.`
      : input.note ??
        `Your application status is now ${input.status.replace(/_/g, " ")}.`;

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
      [app.applicant_id, notificationTitle, notificationBody, notificationLink]
    );

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'application_decision', 'applications', $2, $3, 'success')
      `,
      [user.id, app.id, `Changed application status ${app.status} -> ${input.status}`]
    );
  });

  let emailNotification: EmailDispatchResult | undefined;
  if (input.status === "accepted" && applicantEmail) {
    emailNotification = await sendApplicationAcceptedEmail({
      to: applicantEmail,
      applicantFirstName,
      courseTitle,
      courseSlug,
      programName,
      reference: app.reference,
      reviewerNote: input.note,
    });
  }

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
    {
      category: "Application",
      title: notificationTitle,
      applicationId: app.id,
      status: input.status,
      courseSlug: courseSlug || undefined,
    }
  );

  return { id: app.id, status: input.status, emailNotification };
}

export async function enrollAcceptedApplicant(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  applicationId: string,
  cohortId: string
) {
  const { transaction } = getDeps();

  const result = await transaction(async (tx) => {
    const appRes = await tx.query<{
      id: string;
      applicant_id: string;
      program_id: string;
      status: ApplicationStatus;
    }>(
      "SELECT id, applicant_id, program_id, status FROM applications WHERE id = $1 FOR UPDATE",
      [applicationId]
    );
    const app = appRes.rows[0];
    if (!app) throw new NotFoundError("Application not found");
    assertReviewerProgramScope(user, scope, app.program_id);
    assertTransitionAllowed(app.status, "enrolled");

    const cohortRes = await tx.query<{ id: string; capacity: number }>(
      "SELECT id, capacity FROM cohorts WHERE id = $1 FOR UPDATE",
      [cohortId]
    );
    const cohort = cohortRes.rows[0];
    if (!cohort) throw new NotFoundError("Target cohort not found");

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
        RETURNING id
      `,
      [app.applicant_id, cohort.id]
    );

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
        VALUES ($1, 'Welcome to your Songa cohort!', 'Your enrollment is confirmed. Access your participant portal now.', 'Training', '/participant')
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
             role, status, education_level, school_or_institution, bio, created_at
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
          updated_at = NOW()
      WHERE id = $8
      RETURNING id, first_name, last_name, email, phone, country, role, status,
                education_level, school_or_institution, bio, updated_at
    `,
    [
      patch.firstName ?? null,
      patch.lastName ?? null,
      patch.phone ?? null,
      patch.country ?? null,
      patch.educationLevel ?? null,
      patch.schoolOrInstitution ?? null,
      patch.bio ?? null,
      userId,
    ]
  );
  return res.rows[0];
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

export async function createSupportTicket(
  user: AuthenticatedRequestUser,
  input: { subject: string; message: string }
) {
  const { query } = getDeps();
  const userRes = await query<{ first_name: string; last_name: string; phone: string | null }>(
    "SELECT first_name, last_name, phone FROM users WHERE id = $1",
    [user.id]
  );
  const fullName = userRes.rows[0]
    ? `${userRes.rows[0].first_name} ${userRes.rows[0].last_name}`
    : user.email;

  const res = await query<{ id: string }>(
    `
      INSERT INTO contact_messages (name, email, phone, subject, message, topic, status)
      VALUES ($1, $2, $3, $4, $5, 'Support', 'new')
      RETURNING id
    `,
    [fullName, user.email, userRes.rows[0]?.phone ?? null, input.subject, input.message]
  );

  realtimeService.broadcastInvalidation({
    rooms: ["role:admin", "role:coordinator"],
    entity: "cms",
    scope: "role",
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });

  return { ticketId: res.rows[0]?.id, status: "new" as const };
}
