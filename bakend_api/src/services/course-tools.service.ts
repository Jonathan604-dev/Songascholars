// Copy a whole course into a new draft, or delete a course nobody has used.
import crypto from "node:crypto";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser, PermissionScope } from "../types/index.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../utils/errors.js";
import { cacheService } from "./cache.service.js";
import { writeCourseAudit } from "./course-review.service.js";
import {
  COURSE_COHORT_ORDER_SQL,
  cohortCourseIdSql,
  publishStatusSql,
} from "./course-rules.js";
import { assertProgramAccess, getDeps } from "./programs.service.js";
import { realtimeService } from "./realtime.service.js";

function announceCourseChange(programId: string, courseId: string): void {
  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", `program:${programId}`, "role:admin", "role:super_admin", "role:manager"],
    entity: "opportunities",
    scope: "public",
    ids: [courseId],
    domainEvent: SOCKET_EVENTS.OPPORTUNITY_UPDATED,
  });
}

export async function duplicateCourse(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  courseId: string
) {
  const { transaction } = getDeps();
  const result = await transaction(async (tx) => {
    const sourceRes = await tx.query<{
      id: string;
      slug: string;
      title: string;
      program_id: string;
    }>("SELECT id, slug, title, program_id FROM opportunities WHERE id = $1 FOR UPDATE", [
      courseId,
    ]);
    const source = sourceRes.rows[0];
    if (!source) throw new NotFoundError("Course not found");
    assertProgramAccess(user, scope, source.program_id);

    const cohortRes = await tx.query<{ id: string }>(
      `
        SELECT c.id FROM cohorts c
        WHERE ${cohortCourseIdSql("c")} = $1::uuid
        ORDER BY ${COURSE_COHORT_ORDER_SQL}
        LIMIT 1
      `,
      [courseId]
    );
    const sourceCohortId = cohortRes.rows[0]?.id ?? null;
    if (sourceCohortId) {
      // An older classroom may be matched only because its activity has one course.
      // Adding the copy would break that match, so save the link first.
      await tx.query(
        "UPDATE cohorts SET opportunity_id = $1 WHERE id = $2 AND opportunity_id IS NULL",
        [courseId, sourceCohortId]
      );
    }

    const title = `${source.title.slice(0, 230)} (Copy)`;
    const slug = `${source.slug.slice(0, 150)}-copy-${Date.now().toString(36)}`;
    const createdRes = await tx.query<{ id: string }>(
      `
        INSERT INTO opportunities (
          slug, title, program_id, activity_id, category, summary, description,
          eligibility, benefits, requirements, age_min, age_max, gender_focus,
          location, mode, opens_at, deadline, start_date, status, cover_media_id,
          cover_image_url, publish_status, course_meta_json
        )
        SELECT $2, $3, program_id, activity_id, category, summary, description,
               eligibility, benefits, requirements, age_min, age_max, gender_focus,
               location, mode, NOW(), GREATEST(deadline, NOW() + INTERVAL '60 days'),
               CASE WHEN start_date > NOW() THEN start_date END, 'draft', cover_media_id,
               cover_image_url, 'draft',
               COALESCE(course_meta_json, '{}'::jsonb) - 'review' - 'endDate'
        FROM opportunities WHERE id = $1
        RETURNING id
      `,
      [courseId, slug, title]
    );
    const newCourseId = createdRes.rows[0]!.id;
    const copied = { chapters: 0, lessons: 0, quizzes: 0, assignments: 0 };

    if (sourceCohortId) {
      const newCohortRes = await tx.query<{ id: string }>(
        `
          INSERT INTO cohorts (activity_id, name, start_date, end_date, location, capacity, status, opportunity_id)
          SELECT activity_id, $2, GREATEST(start_date, NOW()),
                 GREATEST(start_date, NOW()) + (end_date - start_date),
                 location, capacity, 'upcoming', $3
          FROM cohorts WHERE id = $1
          RETURNING id
        `,
        [sourceCohortId, title.slice(0, 200), newCourseId]
      );
      const newCohortId = newCohortRes.rows[0]!.id;

      const oldChapters = (
        await tx.query<{ id: string }>("SELECT id FROM course_chapters WHERE cohort_id = $1", [
          sourceCohortId,
        ])
      ).rows.map((r) => r.id);
      const newChapters = oldChapters.map(() => crypto.randomUUID());
      const oldLessons = (
        await tx.query<{ id: string }>("SELECT id FROM learning_materials WHERE cohort_id = $1", [
          sourceCohortId,
        ])
      ).rows.map((r) => r.id);
      const newLessons = oldLessons.map(() => crypto.randomUUID());

      await tx.query(
        `
          INSERT INTO course_chapters (
            id, cohort_id, title, description, cover_image_url, learning_objectives,
            chapter_order, created_by
          )
          SELECT m.new_id, $3, ch.title, ch.description, ch.cover_image_url,
                 ch.learning_objectives, ch.chapter_order, $4
          FROM UNNEST($1::uuid[], $2::uuid[]) AS m(old_id, new_id)
          INNER JOIN course_chapters ch ON ch.id = m.old_id
        `,
        [oldChapters, newChapters, newCohortId, user.id]
      );
      await tx.query(
        `
          INSERT INTO learning_materials (
            id, cohort_id, chapter_id, title, type, category, url, media_id, added_by,
            module_name, lesson_order, description, duration_minutes, content_markdown,
            video_thumbnail_url, video_transcript, video_captions_url,
            practical_instructions, learning_objectives, is_locked
          )
          SELECT m.new_id, $5, cm.new_id, lm.title, lm.type, lm.category, lm.url, lm.media_id, $6,
                 lm.module_name, lm.lesson_order, lm.description, lm.duration_minutes,
                 lm.content_markdown, lm.video_thumbnail_url, lm.video_transcript,
                 lm.video_captions_url, lm.practical_instructions, lm.learning_objectives,
                 lm.is_locked
          FROM UNNEST($1::uuid[], $2::uuid[]) AS m(old_id, new_id)
          INNER JOIN learning_materials lm ON lm.id = m.old_id
          LEFT JOIN UNNEST($3::uuid[], $4::uuid[]) AS cm(old_id, new_id) ON cm.old_id = lm.chapter_id
        `,
        [oldLessons, newLessons, oldChapters, newChapters, newCohortId, user.id]
      );
      await tx.query(
        `
          INSERT INTO lesson_resources (
            lesson_id, media_id, document_id, file_name, description, file_type,
            size_bytes, url, allow_download, uploaded_by
          )
          SELECT m.new_id, r.media_id, r.document_id, r.file_name, r.description, r.file_type,
                 r.size_bytes, r.url, r.allow_download, $3
          FROM UNNEST($1::uuid[], $2::uuid[]) AS m(old_id, new_id)
          INNER JOIN lesson_resources r ON r.lesson_id = m.old_id
        `,
        [oldLessons, newLessons, user.id]
      );
      // Opening dates belong to the old run, so copied quizzes start without any.
      const quizRes = await tx.query<{ id: string }>(
        `
          INSERT INTO course_quizzes (
            cohort_id, chapter_id, lesson_id, title, description, instructions,
            questions_json, passing_score, created_by, time_limit_minutes, total_marks,
            max_attempts, randomize_questions, show_results_immediately, allow_answer_review
          )
          SELECT $6, cm.new_id, lm.new_id, q.title, q.description, q.instructions,
                 q.questions_json, q.passing_score, $7, q.time_limit_minutes, q.total_marks,
                 q.max_attempts, q.randomize_questions, q.show_results_immediately,
                 q.allow_answer_review
          FROM course_quizzes q
          LEFT JOIN UNNEST($1::uuid[], $2::uuid[]) AS cm(old_id, new_id) ON cm.old_id = q.chapter_id
          LEFT JOIN UNNEST($3::uuid[], $4::uuid[]) AS lm(old_id, new_id) ON lm.old_id = q.lesson_id
          WHERE q.cohort_id = $5
          RETURNING id
        `,
        [oldChapters, newChapters, oldLessons, newLessons, sourceCohortId, newCohortId, user.id]
      );
      // Due dates move by as much as the start date did.
      const assignmentRes = await tx.query<{ id: string }>(
        `
          INSERT INTO assignments (
            cohort_id, chapter_id, lesson_id, title, description, instructions, due_date,
            max_score, created_by, assignment_type, passing_score, submission_format,
            allowed_file_types, max_file_size_mb, max_attempts, late_policy, rubric_json,
            resource_url, starter_files_json
          )
          SELECT nc.id, cm.new_id, lm.new_id, a.title, a.description, a.instructions,
                 GREATEST(a.due_date + (nc.start_date - oc.start_date), nc.start_date + INTERVAL '7 days'),
                 a.max_score, $7, a.assignment_type, a.passing_score, a.submission_format,
                 a.allowed_file_types, a.max_file_size_mb, a.max_attempts, a.late_policy,
                 a.rubric_json, a.resource_url, a.starter_files_json
          FROM assignments a
          INNER JOIN cohorts oc ON oc.id = a.cohort_id
          INNER JOIN cohorts nc ON nc.id = $6
          LEFT JOIN UNNEST($1::uuid[], $2::uuid[]) AS cm(old_id, new_id) ON cm.old_id = a.chapter_id
          LEFT JOIN UNNEST($3::uuid[], $4::uuid[]) AS lm(old_id, new_id) ON lm.old_id = a.lesson_id
          WHERE a.cohort_id = $5
          RETURNING id
        `,
        [oldChapters, newChapters, oldLessons, newLessons, sourceCohortId, newCohortId, user.id]
      );
      copied.chapters = oldChapters.length;
      copied.lessons = oldLessons.length;
      copied.quizzes = quizRes.rows.length;
      copied.assignments = assignmentRes.rows.length;
    }

    await writeCourseAudit(
      tx.query,
      user.id,
      "course_duplicated",
      newCourseId,
      `Copied course "${source.title}"`
    );
    return { id: newCourseId, title, programId: source.program_id, copied };
  });

  announceCourseChange(result.programId, result.id);
  return result;
}

export async function deleteCourse(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  courseId: string
) {
  const { transaction } = getDeps();
  const result = await transaction(async (tx) => {
    // The locks stop anyone applying or enrolling while the checks below run.
    const courseRes = await tx.query<{
      id: string;
      title: string;
      program_id: string;
      publish_status: string;
    }>(
      `SELECT o.id, o.title, o.program_id, ${publishStatusSql("o")} AS publish_status
       FROM opportunities o WHERE o.id = $1 FOR UPDATE`,
      [courseId]
    );
    const course = courseRes.rows[0];
    if (!course) throw new NotFoundError("Course not found");
    assertProgramAccess(user, scope, course.program_id);
    if (
      user.role !== "admin" &&
      user.role !== "super_admin" &&
      course.publish_status !== "draft"
    ) {
      throw new ForbiddenError(
        "You can delete drafts only. Archive this course, or ask an administrator to delete it."
      );
    }
    await tx.query("SELECT id FROM cohorts WHERE opportunity_id = $1 FOR UPDATE", [courseId]);

    const usageRes = await tx.query<{
      applications: number;
      waitlist: number;
      enrollments: number;
      certificates: number;
    }>(
      `
        WITH classrooms AS (
          SELECT c.id FROM cohorts c WHERE ${cohortCourseIdSql("c")} = $1::uuid
        )
        SELECT
          (SELECT COUNT(*)::int FROM applications WHERE opportunity_id = $1::uuid) AS applications,
          (SELECT COUNT(*)::int FROM opportunity_waitlist WHERE opportunity_id = $1::uuid) AS waitlist,
          (SELECT COUNT(*)::int FROM enrollments WHERE cohort_id IN (SELECT id FROM classrooms)) AS enrollments,
          (SELECT COUNT(*)::int FROM certificates WHERE cohort_id IN (SELECT id FROM classrooms)) AS certificates
      `,
      [courseId]
    );
    const usage = usageRes.rows[0]!;
    if (usage.applications + usage.waitlist + usage.enrollments + usage.certificates > 0) {
      throw new ConflictError(
        `This course has student records (${usage.enrollments} enrolled, ${usage.applications} applications, ${usage.waitlist} on the waiting list), so it cannot be deleted. Archive it instead.`
      );
    }

    await tx.query("DELETE FROM cohorts WHERE opportunity_id = $1", [courseId]);
    await tx.query("DELETE FROM opportunities WHERE id = $1", [courseId]);
    await writeCourseAudit(
      tx.query,
      user.id,
      "course_deleted",
      courseId,
      `Deleted course "${course.title}"`
    );
    return { id: courseId, title: course.title, programId: course.program_id };
  });

  announceCourseChange(result.programId, result.id);
  return result;
}
