// What learners say and hear around their courses: class feedback, skill marks,
// questions under lessons and course reviews.
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../utils/errors.js";
import { toIsoText } from "../utils/dates.js";
import { installed, orIfNotInstalled } from "../utils/missing-table.js";
import { cohortCourseIdSql, cohortTitleSql } from "./course-rules.js";
import { assertCohortAccess, getDeps } from "./learning.service.js";
import { notifyUsers } from "./notifications.service.js";
import { realtimeService } from "./realtime.service.js";

type Row = Record<string, unknown>;

const isLearner = (user: AuthenticatedRequestUser) =>
  user.role === "applicant" || user.role === "participant";
const fullName = (r: Row) => `${String(r.first_name ?? "")} ${String(r.last_name ?? "")}`.trim();
/** Learners see each other as "Aline T.", never with the full name. */
const shortName = (r: Row) => {
  const initial = String(r.last_name ?? "").trim().charAt(0);
  return `${String(r.first_name ?? "").trim()}${initial ? ` ${initial}.` : ""}`;
};
const nameFor = (viewer: AuthenticatedRequestUser, r: Row) =>
  isLearner(viewer) && ["applicant", "participant"].includes(String(r.role))
    ? shortName(r)
    : fullName(r);

function assertLearner(user: AuthenticatedRequestUser) {
  if (!isLearner(user)) throw new ForbiddenError("Only learners can do this");
}
function assertStaff(user: AuthenticatedRequestUser) {
  if (!["mentor", "coordinator", "manager", "admin", "super_admin"].includes(user.role)) {
    throw new ForbiddenError("This page is for staff");
  }
}

/** Limits a query on cohorts "c" (joined to activities "pa") to the classrooms of this staff member. */
const STAFF_SCOPE_SQL = `($1::boolean
  OR pa.program_id = ANY($2::uuid[])
  OR EXISTS (SELECT 1 FROM cohort_mentors sm WHERE sm.cohort_id = c.id AND sm.mentor_id = $3))`;
function staffScope(user: AuthenticatedRequestUser): unknown[] {
  assertStaff(user);
  return [
    user.role === "admin" || user.role === "super_admin",
    // Mentors only see the classrooms they teach.
    user.role === "mentor" ? [] : user.assignedProgramIds,
    user.id,
  ];
}

/** Refreshes the pages of the classroom's learners and of its staff. */
function announce(cohortId: string): void {
  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${cohortId}`, `staff-cohort:${cohortId}`, "role:admin", "role:super_admin"],
    entity: "community",
    scope: "cohort",
  });
}

// ---------------------------------------------------------------------------
// The learner's own feedback, skill marks and reviews
// ---------------------------------------------------------------------------
export async function getMyCommunity(user: AuthenticatedRequestUser) {
  assertLearner(user);
  const { query } = getDeps();
  const [feedback, skills, reviews] = await Promise.all([
    query<Row>(
      `SELECT DISTINCT ON (session_id) session_id, rating, went_well, could_improve, anonymous
       FROM session_feedback WHERE participant_id = $1
       ORDER BY session_id, created_at DESC`,
      [user.id]
    ),
    query<Row>(
      `SELECT s.id, s.cohort_id, ${cohortTitleSql("c")} AS course_title, s.date::text AS date,
              s.scores, s.notes, u.first_name, u.last_name
       FROM assessments s
       INNER JOIN cohorts c ON c.id = s.cohort_id
       LEFT JOIN users u ON u.id = s.evaluator_id
       WHERE s.participant_id = $1
       ORDER BY s.date DESC, s.created_at DESC`,
      [user.id]
    ),
    orIfNotInstalled(
      query<Row>(
        "SELECT opportunity_id, rating, comment FROM course_reviews WHERE participant_id = $1",
        [user.id]
      ),
      null
    ),
  ]);
  return {
    classFeedback: feedback.rows.map((r) => ({
      sessionId: String(r.session_id),
      rating: Number(r.rating),
      wentWell: String(r.went_well ?? ""),
      couldImprove: String(r.could_improve ?? ""),
      anonymous: Boolean(r.anonymous),
    })),
    skills: skills.rows.map((r) => ({
      id: String(r.id),
      cohortId: String(r.cohort_id),
      courseTitle: String(r.course_title ?? ""),
      date: String(r.date),
      scores: (r.scores as Record<string, number>) ?? {},
      notes: String(r.notes ?? ""),
      teacher: fullName(r),
    })),
    /** False until the reviews table is installed. */
    reviewsOn: reviews !== null,
    reviews: (reviews?.rows ?? []).map((r) => ({
      courseId: String(r.opportunity_id),
      rating: Number(r.rating),
      comment: String(r.comment ?? ""),
    })),
  };
}

// ---------------------------------------------------------------------------
// Class feedback, staff side (learners send it with submitSessionFeedback)
// ---------------------------------------------------------------------------
export async function listClassFeedbackTotals(user: AuthenticatedRequestUser) {
  const res = await getDeps().query<Row>(
    `SELECT f.session_id, COUNT(*)::int AS answers, AVG(f.rating)::float AS average
     FROM session_feedback f
     INNER JOIN cohorts c ON c.id = f.cohort_id
     INNER JOIN program_activities pa ON pa.id = c.activity_id
     WHERE ${STAFF_SCOPE_SQL}
     GROUP BY f.session_id`,
    staffScope(user)
  );
  return {
    items: res.rows.map((r) => ({
      sessionId: String(r.session_id),
      answers: Number(r.answers),
      average: Math.round(Number(r.average) * 10) / 10,
    })),
  };
}

export async function getClassFeedback(user: AuthenticatedRequestUser, sessionId: string) {
  assertStaff(user);
  const { query } = getDeps();
  const cls = await query<{ cohort_id: string }>(
    "SELECT cohort_id FROM training_sessions WHERE id = $1",
    [sessionId]
  );
  if (!cls.rows[0]) throw new NotFoundError("Training session not found");
  await assertCohortAccess(user, cls.rows[0].cohort_id);
  const res = await query<Row>(
    `SELECT f.id, f.rating, f.went_well, f.could_improve, f.anonymous, u.first_name, u.last_name
     FROM session_feedback f INNER JOIN users u ON u.id = f.participant_id
     WHERE f.session_id = $1 ORDER BY f.created_at DESC`,
    [sessionId]
  );
  return {
    items: res.rows.map((r) => ({
      id: String(r.id),
      rating: Number(r.rating),
      wentWell: String(r.went_well ?? ""),
      couldImprove: String(r.could_improve ?? ""),
      // The name must never leave the server when the learner chose to hide it.
      name: r.anonymous ? null : fullName(r),
    })),
  };
}

// ---------------------------------------------------------------------------
// Questions under a lesson
// ---------------------------------------------------------------------------
interface LessonPlace {
  id: string;
  cohort_id: string;
  title: string;
  course_title: string;
}

async function loadLesson(user: AuthenticatedRequestUser, lessonId: string): Promise<LessonPlace> {
  const res = await getDeps().query<LessonPlace & Row>(
    `SELECT m.id, m.cohort_id, m.title, ${cohortTitleSql("c")} AS course_title
     FROM learning_materials m INNER JOIN cohorts c ON c.id = m.cohort_id WHERE m.id = $1`,
    [lessonId]
  );
  const lesson = res.rows[0];
  if (!lesson) throw new NotFoundError("Lesson not found");
  await assertCohortAccess(user, lesson.cohort_id);
  return lesson;
}

async function loadAnswers(viewer: AuthenticatedRequestUser, questionIds: string[]) {
  const byQuestion = new Map<string, unknown[]>();
  if (questionIds.length === 0) return byQuestion;
  const res = await getDeps().query<Row>(
    `SELECT a.id, a.question_id, a.author_id, a.body, a.created_at,
            u.first_name, u.last_name, u.role::text AS role
     FROM lesson_answers a INNER JOIN users u ON u.id = a.author_id
     WHERE a.question_id = ANY($1::uuid[]) ORDER BY a.created_at ASC`,
    [questionIds]
  );
  for (const r of res.rows) {
    const list = byQuestion.get(String(r.question_id)) ?? [];
    list.push(toPost(viewer, r));
    byQuestion.set(String(r.question_id), list);
  }
  return byQuestion;
}

const toPost = (viewer: AuthenticatedRequestUser, r: Row) => ({
  id: String(r.id),
  body: String(r.body),
  createdAt: toIsoText(r.created_at),
  name: nameFor(viewer, r),
  fromTeam: !["applicant", "participant"].includes(String(r.role)),
  mine: String(r.author_id) === viewer.id,
});

export async function listLessonQuestions(user: AuthenticatedRequestUser, lessonId: string) {
  await loadLesson(user, lessonId);
  const res = await orIfNotInstalled(
    getDeps().query<Row>(
      `SELECT q.id, q.author_id, q.body, q.created_at, u.first_name, u.last_name, u.role::text AS role
       FROM lesson_questions q INNER JOIN users u ON u.id = q.author_id
       WHERE q.lesson_id = $1 ORDER BY q.created_at DESC LIMIT 100`,
      [lessonId]
    ),
    null
  );
  if (!res) return { available: false, items: [] };
  const answers = await loadAnswers(user, res.rows.map((r) => String(r.id)));
  return {
    available: true,
    items: res.rows.map((r) => ({ ...toPost(user, r), answers: answers.get(String(r.id)) ?? [] })),
  };
}

export async function askQuestion(user: AuthenticatedRequestUser, lessonId: string, body: string) {
  assertLearner(user);
  const lesson = await loadLesson(user, lessonId);
  const { query } = getDeps();
  const res = await installed(
    query<{ id: string }>(
      "INSERT INTO lesson_questions (lesson_id, author_id, body) VALUES ($1, $2, $3) RETURNING id",
      [lesson.id, user.id, body]
    )
  );
  const team = await query<{ id: string; role: string; slug: string }>(
    `SELECT DISTINCT u.id, u.role::text AS role, p.slug
     FROM cohorts c
     INNER JOIN program_activities pa ON pa.id = c.activity_id
     INNER JOIN programs p ON p.id = pa.program_id
     INNER JOIN users u ON u.status = 'active' AND (
       (u.role = 'mentor' AND EXISTS (
         SELECT 1 FROM cohort_mentors cm WHERE cm.cohort_id = c.id AND cm.mentor_id = u.id))
       OR (u.role = 'coordinator' AND EXISTS (
         SELECT 1 FROM program_staff_assignments s WHERE s.program_id = p.id AND s.user_id = u.id)))
     WHERE c.id = $1`,
    [lesson.cohort_id]
  );
  const links = new Map<string, string[]>();
  for (const member of team.rows) {
    const portal =
      member.role === "mentor"
        ? "mentor"
        : ["girls-initiative", "leadership-academy"].includes(member.slug)
          ? member.slug
          : "coordinator";
    links.set(`/${portal}/questions`, [...(links.get(`/${portal}/questions`) ?? []), member.id]);
  }
  for (const [link, ids] of links) {
    await notifyUsers(query, ids, {
      title: "A learner asked a question",
      body: `${lesson.course_title}, ${lesson.title}: ${body}`,
      category: "Questions",
      link,
    });
  }
  announce(lesson.cohort_id);
  return { id: res.rows[0]?.id };
}

async function loadQuestion(user: AuthenticatedRequestUser, questionId: string) {
  const res = await installed(
    getDeps().query<{ lesson_id: string; author_id: string }>(
      "SELECT lesson_id, author_id FROM lesson_questions WHERE id = $1",
      [questionId]
    )
  );
  const question = res.rows[0];
  if (!question) throw new NotFoundError("This question was removed.");
  return { ...question, lesson: await loadLesson(user, question.lesson_id) };
}

export async function answerQuestion(
  user: AuthenticatedRequestUser,
  questionId: string,
  body: string
) {
  const { lesson, author_id } = await loadQuestion(user, questionId);
  const { query } = getDeps();
  const res = await query<{ id: string }>(
    "INSERT INTO lesson_answers (question_id, author_id, body) VALUES ($1, $2, $3) RETURNING id",
    [questionId, user.id, body]
  );
  if (author_id !== user.id) {
    await notifyUsers(query, [author_id], {
      title: "Your question has an answer",
      body: `${lesson.course_title}, ${lesson.title}: ${body}`,
      category: "Questions",
      link: `/applicant/my-courses/${lesson.cohort_id}?lesson=${lesson.id}`,
    });
  }
  announce(lesson.cohort_id);
  return { id: res.rows[0]?.id };
}

/** Learners remove their own words; staff may remove anything in their classrooms. */
export async function removePost(
  user: AuthenticatedRequestUser,
  kind: "question" | "answer",
  id: string
) {
  const { query } = getDeps();
  let questionId = id;
  let authorId: string | null = null;
  if (kind === "answer") {
    const res = await installed(
      query<{ question_id: string; author_id: string }>(
        "SELECT question_id, author_id FROM lesson_answers WHERE id = $1",
        [id]
      )
    );
    if (!res.rows[0]) throw new NotFoundError("This answer was removed already.");
    questionId = res.rows[0].question_id;
    authorId = res.rows[0].author_id;
  }
  const question = await loadQuestion(user, questionId);
  if (isLearner(user) && (authorId ?? question.author_id) !== user.id) {
    throw new ForbiddenError("You can only remove your own words");
  }
  await query(
    `DELETE FROM ${kind === "answer" ? "lesson_answers" : "lesson_questions"} WHERE id = $1`,
    [id]
  );
  announce(question.lesson.cohort_id);
  return { removed: true };
}

export async function listStaffQuestions(user: AuthenticatedRequestUser) {
  const scope = staffScope(user);
  const res = await orIfNotInstalled(
    getDeps().query<Row>(
      `SELECT q.id, q.author_id, q.body, q.created_at, u.first_name, u.last_name,
              u.role::text AS role, m.title AS lesson_title, pa.program_id,
              ${cohortTitleSql("c")} AS course_title
       FROM lesson_questions q
       INNER JOIN users u ON u.id = q.author_id
       INNER JOIN learning_materials m ON m.id = q.lesson_id
       INNER JOIN cohorts c ON c.id = m.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE ${STAFF_SCOPE_SQL}
       ORDER BY q.created_at DESC LIMIT 300`,
      scope
    ),
    null
  );
  if (!res) return { available: false, items: [] };
  const answers = await loadAnswers(user, res.rows.map((r) => String(r.id)));
  return {
    available: true,
    items: res.rows.map((r) => ({
      ...toPost(user, r),
      lessonTitle: String(r.lesson_title),
      courseTitle: String(r.course_title ?? ""),
      programId: String(r.program_id),
      answers: answers.get(String(r.id)) ?? [],
    })),
  };
}

// ---------------------------------------------------------------------------
// Course reviews
// ---------------------------------------------------------------------------
export async function saveCourseReview(
  user: AuthenticatedRequestUser,
  courseId: string,
  input: { rating: number; comment: string }
) {
  assertLearner(user);
  const { query } = getDeps();
  const res = await query<{ cohort_id: string; finished: boolean }>(
    `SELECT c.id AS cohort_id,
            (e.status = 'completed' OR EXISTS (
              SELECT 1 FROM certificates k
              WHERE k.cohort_id = c.id AND k.participant_id = e.participant_id AND k.status = 'issued'
            )) AS finished
     FROM enrollments e INNER JOIN cohorts c ON c.id = e.cohort_id
     WHERE e.participant_id = $1 AND e.status <> 'withdrawn' AND ${cohortCourseIdSql("c")} = $2::uuid
     ORDER BY finished DESC LIMIT 1`,
    [user.id, courseId]
  );
  const mine = res.rows[0];
  if (!mine) throw new ForbiddenError("You are not in this course");
  if (!mine.finished) throw new ConflictError("Finish the course first. Then you can review it.");
  await installed(
    query(
      `INSERT INTO course_reviews (opportunity_id, participant_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (opportunity_id, participant_id)
       DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = NOW()`,
      [courseId, user.id, input.rating, input.comment]
    )
  );
  announce(mine.cohort_id);
  return { saved: true };
}

/** What everyone who is signed in may read about a published course. */
export async function listCourseReviews(user: AuthenticatedRequestUser, courseId: string) {
  const res = await orIfNotInstalled(
    getDeps().query<Row>(
      `SELECT r.participant_id, r.rating, r.comment, r.updated_at,
              u.first_name, u.last_name, u.role::text AS role,
              COUNT(*) OVER ()::int AS total, AVG(r.rating) OVER ()::float AS average
       FROM course_reviews r
       INNER JOIN users u ON u.id = r.participant_id
       INNER JOIN opportunities o ON o.id = r.opportunity_id
       WHERE r.opportunity_id = $1 AND NOT r.hidden AND o.status <> 'draft'
         AND COALESCE(o.publish_status, 'published') = 'published'
       ORDER BY (r.comment <> '') DESC, r.updated_at DESC LIMIT 20`,
      [courseId]
    ),
    null
  );
  const first = res?.rows[0];
  return {
    total: Number(first?.total ?? 0),
    average: first ? Math.round(Number(first.average) * 10) / 10 : null,
    items: (res?.rows ?? [])
      .filter((r) => r.comment)
      .map((r) => ({
        name: nameFor(user, r),
        rating: Number(r.rating),
        comment: String(r.comment),
        date: toIsoText(r.updated_at),
      })),
  };
}

const REVIEW_SCOPE_SQL = "($1::boolean OR o.program_id = ANY($2::uuid[]))";

export async function listStaffReviews(user: AuthenticatedRequestUser) {
  const [all, programIds] = staffScope(user);
  const res = await orIfNotInstalled(
    getDeps().query<Row>(
      `SELECT r.opportunity_id, r.participant_id, r.rating, r.comment, r.hidden, r.updated_at,
              o.title AS course_title, o.program_id, u.first_name, u.last_name
       FROM course_reviews r
       INNER JOIN opportunities o ON o.id = r.opportunity_id
       INNER JOIN users u ON u.id = r.participant_id
       WHERE ${REVIEW_SCOPE_SQL}
       ORDER BY r.updated_at DESC LIMIT 300`,
      [all, programIds]
    ),
    null
  );
  return {
    items: (res?.rows ?? []).map((r) => ({
      courseId: String(r.opportunity_id),
      participantId: String(r.participant_id),
      courseTitle: String(r.course_title),
      programId: String(r.program_id),
      name: fullName(r),
      rating: Number(r.rating),
      comment: String(r.comment ?? ""),
      hidden: Boolean(r.hidden),
      date: toIsoText(r.updated_at),
    })),
  };
}

export async function hideReview(
  user: AuthenticatedRequestUser,
  input: { courseId: string; participantId: string; hidden: boolean }
) {
  const [all, programIds] = staffScope(user);
  const res = await installed(
    getDeps().query<{ opportunity_id: string }>(
      `UPDATE course_reviews r SET hidden = $5
       FROM opportunities o
       WHERE o.id = r.opportunity_id AND ${REVIEW_SCOPE_SQL}
         AND r.opportunity_id = $3 AND r.participant_id = $4
       RETURNING r.opportunity_id`,
      [all, programIds, input.courseId, input.participantId, input.hidden]
    )
  );
  if (!res.rows[0]) throw new NotFoundError("Review not found");
  realtimeService.broadcastInvalidation({
    rooms: ["role:applicant", "role:participant", "role:coordinator", "role:manager", "role:admin"],
    entity: "community",
    scope: "role",
  });
  return { hidden: input.hidden };
}

// ---------------------------------------------------------------------------
// Leaving a course
// ---------------------------------------------------------------------------
export async function leaveCourse(user: AuthenticatedRequestUser, cohortId: string) {
  assertLearner(user);
  await assertCohortAccess(user, cohortId);
  const { transaction, query } = getDeps();
  const title = await transaction(async (tx) => {
    const res = await tx.query<{ id: string; status: string; title: string; course_id: string | null }>(
      `SELECT e.id, e.status::text AS status, ${cohortTitleSql("c")} AS title,
              ${cohortCourseIdSql("c")} AS course_id
       FROM enrollments e INNER JOIN cohorts c ON c.id = e.cohort_id
       WHERE e.participant_id = $1 AND e.cohort_id = $2 FOR UPDATE OF e`,
      [user.id, cohortId]
    );
    const mine = res.rows[0];
    if (!mine || mine.status === "withdrawn") throw new NotFoundError("You are not in this course");
    if (mine.status === "completed") {
      throw new ConflictError("You finished this course, so it stays in your list.");
    }
    await tx.query(
      "UPDATE enrollments SET status = 'withdrawn', updated_at = NOW() WHERE id = $1",
      [mine.id]
    );
    // An application that is still "enrolled" would stop the learner from applying again.
    await tx.query(
      `WITH closed AS (
         UPDATE applications SET status = 'withdrawn', updated_at = NOW()
         WHERE applicant_id = $1 AND opportunity_id = $2 AND status = 'enrolled' RETURNING id
       )
       INSERT INTO application_status_history (application_id, changed_by_id, from_status, to_status, note)
       SELECT id, $1, 'enrolled', 'withdrawn', 'The learner left the course' FROM closed`,
      [user.id, mine.course_id]
    );
    await tx.query(
      `INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
       VALUES ($1, 'course_left', 'learning', $2, 'Learner left the course', 'success')`,
      [user.id, cohortId]
    );
    return mine.title;
  });
  await orIfNotInstalled(
    query(
      `DELETE FROM live_class_bookings b USING training_sessions ts
       WHERE ts.id = b.session_id AND ts.cohort_id = $1 AND b.participant_id = $2
         AND ts.date >= CURRENT_DATE`,
      [cohortId, user.id]
    ),
    null
  );

  realtimeService.leaveCohortRoom(user.id, cohortId);
  for (const entity of ["learning", "applications"] as const) {
    realtimeService.broadcastInvalidation({
      rooms: [`user:${user.id}`, `cohort:${cohortId}`, "role:coordinator", "role:manager"],
      entity,
      scope: "cohort",
      domainEvent:
        entity === "learning" ? SOCKET_EVENTS.LEARNING_UPDATED : SOCKET_EVENTS.APPLICATION_UPDATED,
    });
  }
  return { left: true, title };
}
