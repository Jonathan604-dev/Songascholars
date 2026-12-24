// Learning paths, question bank and starting test (tables from sql/007_learning_guidance.sql).
import type { QueryExecutor } from "../config/database.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { installed, orIfNotInstalled } from "../utils/missing-table.js";
import { writeCourseAudit } from "./course-review.service.js";
import {
  cohortCourseIdSql,
  courseAvailability,
  publishStatusSql,
  quizQuestionResults,
  toLearnerQuestion,
  type QuizQuestion,
} from "./course-rules.js";
import {
  autoGradeProblem,
  placementLevel,
  scorePlacement,
  suggestCourses,
  toCourseLevel,
} from "./guidance-rules.js";
import { getDeps } from "./programs.service.js";
import { realtimeService } from "./realtime.service.js";

type Query = QueryExecutor["query"];

const RETAKE_DAYS = 7;
const VISIBLE_COURSE_SQL = `${publishStatusSql("o")} = 'published' AND o.status <> 'draft'`;

/** Programs this person manages; null means all of them. */
export function managedPrograms(user: AuthenticatedRequestUser): string[] | null {
  if (user.role === "admin" || user.role === "super_admin") return null;
  if (user.role === "coordinator" || user.role === "manager") return user.assignedProgramIds;
  throw new ForbiddenError("You do not have access to this page");
}

export function assertManages(user: AuthenticatedRequestUser, programId: string): void {
  const programs = managedPrograms(user);
  if (programs && !programs.includes(programId)) {
    throw new ForbiddenError("You are not assigned to this program");
  }
}

function assertStudent(user: AuthenticatedRequestUser): void {
  if (user.role !== "applicant" && user.role !== "participant") {
    throw new ForbiddenError("This page is for students");
  }
}

function announce(programId: string): void {
  realtimeService.broadcastInvalidation({
    rooms: [`program:${programId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "program",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });
}

// ---------------------------------------------------------------------------
// Staff overview
// ---------------------------------------------------------------------------
export async function getGuidanceSetup(user: AuthenticatedRequestUser) {
  const programIds = managedPrograms(user);
  const { query } = getDeps();
  const [programs, courses, setup] = await Promise.all([
    query<{ id: string; name: string }>(
      `SELECT id, name FROM programs
       WHERE $1::uuid[] IS NULL OR id = ANY($1::uuid[]) ORDER BY name`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT o.id, o.title, o.program_id, ${publishStatusSql("o")} AS publish_status,
              o.course_meta_json->>'level' AS level
       FROM opportunities o
       WHERE $1::uuid[] IS NULL OR o.program_id = ANY($1::uuid[]) ORDER BY o.title`,
      [programIds]
    ),
    orIfNotInstalled(
      Promise.all([
        query<Record<string, unknown>>(
          `SELECT lp.id, lp.program_id, lp.title, lp.description, lp.status,
                  COALESCE((SELECT ARRAY_AGG(pc.opportunity_id::text ORDER BY pc.position)
                            FROM learning_path_courses pc WHERE pc.path_id = lp.id), '{}') AS course_ids
           FROM learning_paths lp
           WHERE $1::uuid[] IS NULL OR lp.program_id = ANY($1::uuid[]) ORDER BY lp.created_at`,
          [programIds]
        ),
        query<Record<string, unknown>>(
          `SELECT t.*,
                  (SELECT COUNT(*)::int FROM placement_results r WHERE r.program_id = t.program_id) AS taken,
                  (SELECT COUNT(*)::int FROM placement_results r
                   WHERE r.program_id = t.program_id AND r.level = 'beginner') AS beginner,
                  (SELECT COUNT(*)::int FROM placement_results r
                   WHERE r.program_id = t.program_id AND r.level = 'intermediate') AS intermediate,
                  (SELECT COUNT(*)::int FROM placement_results r
                   WHERE r.program_id = t.program_id AND r.level = 'advanced') AS advanced
           FROM placement_tests t
           WHERE $1::uuid[] IS NULL OR t.program_id = ANY($1::uuid[])`,
          [programIds]
        ),
      ]),
      null
    ),
  ]);
  return {
    available: setup !== null,
    programs: programs.rows,
    courses: courses.rows.map((c) => ({
      id: c.id,
      title: c.title,
      programId: c.program_id,
      publishStatus: c.publish_status,
      level: toCourseLevel(c.level),
    })),
    paths: (setup?.[0].rows ?? []).map((p) => ({
      id: p.id,
      programId: p.program_id,
      title: p.title,
      description: p.description,
      status: p.status,
      courseIds: p.course_ids,
    })),
    tests: (setup?.[1].rows ?? []).map((t) => ({
      programId: t.program_id,
      title: t.title,
      isActive: t.is_active,
      intermediateFrom: t.intermediate_from,
      advancedFrom: t.advanced_from,
      questions: t.questions_json,
      results: {
        taken: t.taken,
        beginner: t.beginner,
        intermediate: t.intermediate,
        advanced: t.advanced,
      },
    })),
  };
}

// ---------------------------------------------------------------------------
// Learning paths
// ---------------------------------------------------------------------------
export interface LearningPathInput {
  programId: string;
  title: string;
  description: string;
  status: "draft" | "published";
  courseIds: string[];
}

export async function saveLearningPath(
  user: AuthenticatedRequestUser,
  pathId: string | null,
  input: LearningPathInput
) {
  assertManages(user, input.programId);
  const courseIds = Array.from(new Set(input.courseIds));
  if (input.status === "published" && courseIds.length < 2) {
    throw new ValidationError("Add at least two courses before you publish this path.");
  }
  const { transaction } = getDeps();
  const id = await installed(
    transaction(async (tx) => {
      const known = await tx.query(
        "SELECT id FROM opportunities WHERE id = ANY($1::uuid[]) AND program_id = $2",
        [courseIds, input.programId]
      );
      if (known.rows.length !== courseIds.length) {
        throw new ValidationError("Every course in a path must belong to the same program.");
      }
      // The program is part of the match, so a path can never be moved between programs.
      const saved = pathId
        ? await tx.query<{ id: string }>(
            `UPDATE learning_paths
             SET title = $3, description = $4, status = $5, updated_at = NOW()
             WHERE id = $1 AND program_id = $2 RETURNING id`,
            [pathId, input.programId, input.title, input.description, input.status]
          )
        : await tx.query<{ id: string }>(
            `INSERT INTO learning_paths (program_id, title, description, status, created_by)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [input.programId, input.title, input.description, input.status, user.id]
          );
      const savedId = saved.rows[0]?.id;
      if (!savedId) throw new NotFoundError("Learning path not found");
      await tx.query("DELETE FROM learning_path_courses WHERE path_id = $1", [savedId]);
      await tx.query(
        `INSERT INTO learning_path_courses (path_id, opportunity_id, position)
         SELECT $1, course_id, position
         FROM UNNEST($2::uuid[]) WITH ORDINALITY AS c(course_id, position)`,
        [savedId, courseIds]
      );
      await writeCourseAudit(
        tx.query,
        user.id,
        "learning_path_saved",
        savedId,
        `Saved learning path "${input.title}" (${input.status})`
      );
      return savedId;
    })
  );
  announce(input.programId);
  return { id };
}

export async function deleteLearningPath(user: AuthenticatedRequestUser, pathId: string) {
  const { query } = getDeps();
  const found = await installed(
    query<{ program_id: string; title: string }>(
      "SELECT program_id, title FROM learning_paths WHERE id = $1",
      [pathId]
    )
  );
  const path = found.rows[0];
  if (!path) throw new NotFoundError("Learning path not found");
  assertManages(user, path.program_id);
  await query("DELETE FROM learning_paths WHERE id = $1", [pathId]);
  await writeCourseAudit(
    query,
    user.id,
    "learning_path_deleted",
    pathId,
    `Deleted learning path "${path.title}"`
  );
  announce(path.program_id);
  return { id: pathId };
}

// ---------------------------------------------------------------------------
// Question bank
// ---------------------------------------------------------------------------
export async function listBankQuestions(user: AuthenticatedRequestUser, cohortId: string | null) {
  const programIds = managedPrograms(user);
  const { query } = getDeps();
  const res = await orIfNotInstalled(
    query<Record<string, unknown>>(
      `SELECT b.id, b.program_id, b.topic, b.question_json, b.updated_at
       FROM question_bank b
       WHERE ($1::uuid[] IS NULL OR b.program_id = ANY($1::uuid[]))
         AND ($2::uuid IS NULL OR b.program_id = (
           SELECT pa.program_id FROM cohorts c
           INNER JOIN program_activities pa ON pa.id = c.activity_id WHERE c.id = $2::uuid))
       ORDER BY LOWER(b.topic), b.created_at LIMIT 2000`,
      [programIds, cohortId]
    ),
    null
  );
  return {
    available: res !== null,
    items: (res?.rows ?? []).map((r) => ({
      id: r.id,
      programId: r.program_id,
      topic: r.topic,
      question: r.question_json,
      updatedAt: r.updated_at,
    })),
  };
}

async function resolveBankProgram(
  query: Query,
  input: { programId?: string; cohortId?: string }
): Promise<string> {
  if (input.programId) return input.programId;
  const res = await query<{ program_id: string }>(
    `SELECT pa.program_id FROM cohorts c
     INNER JOIN program_activities pa ON pa.id = c.activity_id WHERE c.id = $1`,
    [input.cohortId]
  );
  if (!res.rows[0]) throw new NotFoundError("Course classroom not found");
  return res.rows[0].program_id;
}

/** Questions already in the bank (same type and wording) are skipped, not added twice. */
export async function addBankQuestions(
  user: AuthenticatedRequestUser,
  input: { programId?: string; cohortId?: string; topic: string; questions: QuizQuestion[] }
) {
  const { query } = getDeps();
  managedPrograms(user);
  const programId = await resolveBankProgram(query, input);
  assertManages(user, programId);
  const res = await installed(
    query<{ id: string }>(
      `INSERT INTO question_bank (program_id, topic, question_json, created_by)
       SELECT $1::uuid, $2, q.question, $4
       FROM (
         SELECT DISTINCT ON (LOWER(value->>'prompt'), value->>'type') value AS question
         FROM jsonb_array_elements($3::jsonb)
       ) q
       WHERE NOT EXISTS (
         SELECT 1 FROM question_bank b
         WHERE b.program_id = $1::uuid
           AND LOWER(b.question_json->>'prompt') = LOWER(q.question->>'prompt')
           AND b.question_json->>'type' = q.question->>'type'
       )
       RETURNING id`,
      [programId, input.topic, JSON.stringify(input.questions), user.id]
    )
  );
  return { added: res.rows.length, skipped: input.questions.length - res.rows.length };
}

async function loadBankQuestionProgram(query: Query, id: string): Promise<string> {
  const res = await installed(
    query<{ program_id: string }>("SELECT program_id FROM question_bank WHERE id = $1", [id])
  );
  if (!res.rows[0]) throw new NotFoundError("Question not found");
  return res.rows[0].program_id;
}

export async function updateBankQuestion(
  user: AuthenticatedRequestUser,
  id: string,
  input: { topic: string; question: QuizQuestion }
) {
  const { query } = getDeps();
  assertManages(user, await loadBankQuestionProgram(query, id));
  await query(
    "UPDATE question_bank SET topic = $2, question_json = $3::jsonb, updated_at = NOW() WHERE id = $1",
    [id, input.topic, JSON.stringify(input.question)]
  );
  return { id };
}

export async function deleteBankQuestion(user: AuthenticatedRequestUser, id: string) {
  const { query } = getDeps();
  assertManages(user, await loadBankQuestionProgram(query, id));
  await query("DELETE FROM question_bank WHERE id = $1", [id]);
  return { id };
}

// ---------------------------------------------------------------------------
// Starting test
// ---------------------------------------------------------------------------
export interface PlacementTestInput {
  title: string;
  isActive: boolean;
  intermediateFrom: number;
  advancedFrom: number;
  questions: QuizQuestion[];
}

export async function savePlacementTest(
  user: AuthenticatedRequestUser,
  programId: string,
  input: PlacementTestInput
) {
  assertManages(user, programId);
  if (input.isActive && input.questions.length < 3) {
    throw new ValidationError("Add at least 3 questions before students can take this test.");
  }
  if (new Set(input.questions.map((q) => q.id)).size !== input.questions.length) {
    throw new ValidationError("The same question is in the test twice.");
  }
  input.questions.forEach((q, i) => {
    const problem = autoGradeProblem(q);
    if (problem) throw new ValidationError(`Question ${i + 1}: ${problem}.`);
  });
  const { query } = getDeps();
  await installed(
    query(
      `INSERT INTO placement_tests (
         program_id, title, is_active, intermediate_from, advanced_from, questions_json, updated_by
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
       ON CONFLICT (program_id) DO UPDATE
       SET title = EXCLUDED.title, is_active = EXCLUDED.is_active,
           intermediate_from = EXCLUDED.intermediate_from, advanced_from = EXCLUDED.advanced_from,
           questions_json = EXCLUDED.questions_json, updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
      [
        programId,
        input.title,
        input.isActive,
        input.intermediateFrom,
        input.advancedFrom,
        JSON.stringify(input.questions),
        user.id,
      ]
    )
  );
  await writeCourseAudit(
    query,
    user.id,
    "starting_test_saved",
    programId,
    `Saved starting test "${input.title}" (${input.isActive ? "on" : "off"})`
  );
  announce(programId);
  return { programId };
}

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------
interface StudentCourseRow {
  id: string;
  title: string;
  summary: string;
  program_id: string;
  status: string;
  opens_at: string | Date | null;
  deadline: string | Date | null;
  age_min: number;
  age_max: number;
  gender_focus: string | null;
  course_meta_json: Record<string, unknown> | null;
  date_of_birth: string | null;
  cohort_id: string | null;
  enrollment_status: string | null;
  progress_percent: number | null;
}

async function loadStudentCourses(query: Query, userId: string) {
  const res = await query<StudentCourseRow>(
    `SELECT o.id, o.title, o.summary, o.program_id, o.course_meta_json,
            o.status::text AS status, o.opens_at, o.deadline, o.age_min, o.age_max,
            o.gender_focus::text AS gender_focus,
            (SELECT u.date_of_birth::text FROM users u WHERE u.id = $1) AS date_of_birth,
            mine.cohort_id, mine.status AS enrollment_status, mine.progress_percent
     FROM opportunities o
     LEFT JOIN LATERAL (
       SELECT e.cohort_id, e.status::text AS status, e.progress_percent
       FROM enrollments e INNER JOIN cohorts c ON c.id = e.cohort_id AND e.status <> 'withdrawn'
       WHERE e.participant_id = $1 AND ${cohortCourseIdSql("c")} = o.id
       ORDER BY e.progress_percent DESC, e.created_at DESC LIMIT 1
     ) mine ON TRUE
     WHERE ${VISIBLE_COURSE_SQL}
     ORDER BY o.created_at`,
    [userId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    programId: r.program_id,
    level: toCourseLevel(r.course_meta_json?.level),
    open: courseAvailability(r, r.date_of_birth, null) === "open",
    cohortId: r.cohort_id,
    progressPercent: Number(r.progress_percent ?? 0),
    state:
      r.enrollment_status === "completed" || Number(r.progress_percent ?? 0) >= 100
        ? ("completed" as const)
        : r.enrollment_status === "active"
          ? ("in_progress" as const)
          : ("not_started" as const),
  }));
}

export async function getMyGuidance(user: AuthenticatedRequestUser) {
  assertStudent(user);
  const { query } = getDeps();
  const loaded = await orIfNotInstalled(
    Promise.all([
      query<Record<string, unknown>>(
        `SELECT lp.id, lp.title, lp.description, p.name AS program_name,
                COALESCE((SELECT ARRAY_AGG(pc.opportunity_id::text ORDER BY pc.position)
                          FROM learning_path_courses pc WHERE pc.path_id = lp.id), '{}') AS course_ids
         FROM learning_paths lp INNER JOIN programs p ON p.id = lp.program_id
         WHERE lp.status = 'published' ORDER BY lp.created_at`
      ),
      query<Record<string, unknown>>(
        `SELECT t.program_id, t.title, p.name AS program_name,
                jsonb_array_length(t.questions_json)::int AS question_count,
                r.percent, r.level, r.taken_at,
                r.taken_at + INTERVAL '${RETAKE_DAYS} days' AS retake_at
         FROM placement_tests t
         INNER JOIN programs p ON p.id = t.program_id
         LEFT JOIN placement_results r ON r.program_id = t.program_id AND r.user_id = $1
         WHERE t.is_active ORDER BY p.name`,
        [user.id]
      ),
    ]),
    null
  );
  if (!loaded) return { available: false, paths: [], tests: [] };
  const [paths, tests] = loaded;
  const courses =
    paths.rows.length + tests.rows.length > 0 ? await loadStudentCourses(query, user.id) : [];
  const byId = new Map(courses.map((c) => [c.id, c]));

  return {
    available: true,
    paths: paths.rows
      .map((p) => {
        const steps = (p.course_ids as string[]).flatMap((id) => byId.get(id) ?? []);
        return {
          id: p.id,
          title: p.title,
          description: p.description,
          programName: p.program_name,
          courses: steps,
        };
      })
      .filter((p) => p.courses.length > 0),
    tests: tests.rows.map((t) => ({
      programId: t.program_id,
      programName: t.program_name,
      title: t.title,
      questionCount: t.question_count,
      result: t.level
        ? {
            percent: t.percent,
            level: t.level,
            takenAt: t.taken_at,
            retakeAt: t.retake_at,
            suggestions: suggestCourses(
              courses.filter(
                (c) =>
                  c.programId === t.program_id &&
                  c.state !== "completed" &&
                  (c.open || c.state === "in_progress")
              ),
              toCourseLevel(t.level)
            ),
          }
        : null,
    })),
  };
}

async function loadActiveTest(query: Query, programId: string) {
  const res = await installed(
    query<{
      title: string;
      intermediate_from: number;
      advanced_from: number;
      questions_json: QuizQuestion[];
    }>(
      `SELECT title, intermediate_from, advanced_from, questions_json
       FROM placement_tests WHERE program_id = $1 AND is_active`,
      [programId]
    )
  );
  if (!res.rows[0]) throw new NotFoundError("This starting test is not available");
  return res.rows[0];
}

export async function getPlacementQuestions(user: AuthenticatedRequestUser, programId: string) {
  assertStudent(user);
  const test = await loadActiveTest(getDeps().query, programId);
  return {
    title: test.title,
    questions: test.questions_json.map((q) => toLearnerQuestion(q, false)),
  };
}

export async function submitPlacement(
  user: AuthenticatedRequestUser,
  programId: string,
  answers: Record<string, unknown>
) {
  assertStudent(user);
  const { query } = getDeps();
  const test = await loadActiveTest(query, programId);
  const percent = scorePlacement(test.questions_json, answers);
  const level = placementLevel(percent, test.intermediate_from, test.advanced_from);
  // The condition also stops two submissions sent at the same moment.
  const saved = await query(
    `INSERT INTO placement_results (user_id, program_id, percent, level)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, program_id) DO UPDATE
     SET percent = EXCLUDED.percent, level = EXCLUDED.level, taken_at = NOW()
     WHERE placement_results.taken_at <= NOW() - INTERVAL '${RETAKE_DAYS} days'
     RETURNING level`,
    [user.id, programId, percent, level]
  );
  if (saved.rows.length === 0) {
    throw new ConflictError(`You can take this test again ${RETAKE_DAYS} days after your last try.`);
  }
  const results = quizQuestionResults(test.questions_json, answers, {
    gradingStatus: "auto_graded",
    score: 0,
  });
  // Marks and the marking guide are shown once, right after the test.
  return {
    percent,
    level,
    score: results.autoScore,
    maxScore: results.items.reduce((sum, r) => sum + r.maxMarks, 0),
    review: test.questions_json.map((q, i) => ({
      ...toLearnerQuestion(q, true),
      selectedAnswer: answers[q.id] ?? null,
      ...results.items[i]!,
    })),
  };
}
