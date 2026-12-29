// Shared course rules: which course a cohort delivers, who may self-enrol, and how quizzes are graded and released.
import { ConflictError, ForbiddenError, ValidationError } from "../utils/errors.js";
import { calculateAgeYears } from "../validators/auth.validator.js";

/**
 * SQL expression for the course (opportunity id) a cohort delivers.
 * Cohorts created before cohorts.opportunity_id existed are matched only when it is
 * unambiguous: same activity and same name, or the only course in the activity.
 * Otherwise NULL, so one course never borrows another course's classroom.
 */
export function cohortCourseIdSql(cohortAlias: string): string {
  const c = cohortAlias;
  return `COALESCE(
    ${c}.opportunity_id,
    (SELECT lo.id FROM opportunities lo
     WHERE lo.activity_id = ${c}.activity_id AND LOWER(TRIM(lo.title)) = LOWER(TRIM(${c}.name))
     ORDER BY lo.created_at ASC, lo.id ASC LIMIT 1),
    (SELECT (ARRAY_AGG(lo.id))[1] FROM opportunities lo
     WHERE lo.activity_id = ${c}.activity_id HAVING COUNT(*) = 1)
  )`;
}

/**
 * Older classes may be matched to their course only because the activity has a single course.
 * Adding another course would break that match, so save the link first.
 */
export async function keepClassCourses(
  query: (text: string, params?: readonly unknown[]) => Promise<unknown>,
  activityId: string
): Promise<void> {
  await query(
    `UPDATE cohorts c SET opportunity_id = ${cohortCourseIdSql("c")}
     WHERE c.activity_id = $1 AND c.opportunity_id IS NULL
       AND ${cohortCourseIdSql("c")} IS NOT NULL`,
    [activityId]
  );
}

/** SQL expression for the name learners know a cohort by: its course title, or the class name when it has none. */
export function cohortTitleSql(cohortAlias: string): string {
  return `COALESCE((SELECT o.title FROM opportunities o WHERE o.id = ${cohortCourseIdSql(cohortAlias)}), ${cohortAlias}.name)`;
}

/** Shared ordering so admins and learners always resolve the same cohort for a course. */
export const COURSE_COHORT_ORDER_SQL =
  "(c.opportunity_id IS NOT NULL) DESC, c.start_date DESC, c.created_at DESC, c.id ASC";

// ---------------------------------------------------------------------------
// Self-enrolment
// ---------------------------------------------------------------------------
export interface EnrollableCourse {
  status: string;
  opens_at: string | Date | null;
  deadline: string | Date | null;
  age_min: number | null;
  age_max: number | null;
  gender_focus: string | null;
  course_meta_json: Record<string, unknown> | null;
}

/** Learners apply first unless staff chose "Start at once" for the course. */
export function courseEnrolmentMode(
  meta: Record<string, unknown> | null | undefined
): "apply" | "instant" {
  return meta?.enrolmentMode === "instant" ? "instant" : "apply";
}

/** True when a parent or guardian agreed at registration or in a sent application. */
export function guardianConsentSql(userId: string): string {
  return `(
    EXISTS (SELECT 1 FROM guardian_consents gc
            WHERE gc.user_id = ${userId} AND gc.consent_given)
    OR EXISTS (SELECT 1 FROM applications ga
               WHERE ga.applicant_id = ${userId} AND ga.status <> 'draft'
                 AND ga.personal_info->'guardian'->>'consentGiven' = 'true')
  )`;
}

export function assertCanSelfEnroll(
  course: EnrollableCourse,
  learner: {
    dateOfBirth: string | Date | null;
    declaredGender: string | null;
    guardianConsent: boolean;
  },
  confirmEligibility: boolean,
  now: Date = new Date()
): void {
  if (course.status !== "open" && course.status !== "closing_soon") {
    throw new ValidationError("Enrolment for this course is not open.");
  }
  if (course.opens_at && new Date(course.opens_at) > now) {
    throw new ValidationError("Enrolment for this course has not opened yet.");
  }
  if (course.deadline && new Date(course.deadline) < now) {
    throw new ValidationError("The enrolment deadline for this course has passed.");
  }

  const meta = course.course_meta_json ?? {};
  if (meta.isFree === false && Number(meta.priceAmount ?? 0) > 0) {
    throw new ValidationError(
      "This is a paid course. Please submit an application so the program team can arrange payment and enrolment."
    );
  }

  if (courseEnrolmentMode(meta) !== "instant") {
    throw new ValidationError("Please apply for this course first.");
  }

  const ageMin = Number(course.age_min ?? 15);
  const ageMax = Number(course.age_max ?? 35);
  if (!learner.dateOfBirth) {
    throw new ValidationError(
      "Please add your date of birth to your profile before enrolling."
    );
  }
  const dob =
    learner.dateOfBirth instanceof Date
      ? learner.dateOfBirth.toISOString().slice(0, 10)
      : String(learner.dateOfBirth).slice(0, 10);
  const age = calculateAgeYears(dob);
  if (age < ageMin || age > ageMax) {
    throw new ValidationError(`This course is for learners aged ${ageMin} to ${ageMax}.`);
  }
  if (age < 18 && !learner.guardianConsent) {
    throw new ValidationError(
      "A parent or guardian must agree first. Please apply for this course and fill in the guardian part."
    );
  }

  if (course.gender_focus === "female") {
    const gender = (learner.declaredGender ?? "").trim().toLowerCase();
    if (gender === "male") {
      throw new ValidationError("This course is for girls and young women.");
    }
    // Accounts do not store gender, so the learner has to confirm it themselves.
    if (gender !== "female" && !confirmEligibility) {
      throw new ValidationError(
        "This course is for girls and young women. Please confirm that you are eligible."
      );
    }
  }
}

export type CourseAvailability =
  | "open"
  | "coming_soon"
  | "not_open_yet"
  | "closed"
  | "full"
  | "too_young"
  | "too_old";

/** Whether this learner can join or apply now, by the same rules as joining and applying. */
export function courseAvailability(
  course: EnrollableCourse,
  dateOfBirth: string | null,
  seatsLeft: number | null,
  now: Date = new Date()
): CourseAvailability {
  if (course.status === "coming_soon") return "coming_soon";
  if (course.status !== "open" && course.status !== "closing_soon") return "closed";
  if (course.opens_at && new Date(course.opens_at) > now) return "not_open_yet";
  if (course.deadline && new Date(course.deadline) < now) return "closed";
  if (dateOfBirth) {
    const age = calculateAgeYears(dateOfBirth);
    if (age < Number(course.age_min ?? 15)) return "too_young";
    if (age > Number(course.age_max ?? 35)) return "too_old";
  }
  // People can still apply for a full course: the team may put them on the waiting list.
  const startsAtOnce = courseEnrolmentMode(course.course_meta_json) === "instant";
  if (startsAtOnce && seatsLeft !== null && seatsLeft <= 0) return "full";
  return "open";
}

/** The course's own seat limit wins; otherwise the cohort's capacity applies. */
export function assertSeatAvailable(
  meta: Record<string, unknown> | null,
  cohortCapacity: number,
  activeLearners: number
): void {
  const maxLearners = Number(meta?.maxLearners ?? 0);
  const seats = maxLearners > 0 ? maxLearners : cohortCapacity;
  if (activeLearners >= seats) {
    throw new ConflictError("This course is full.");
  }
}

// ---------------------------------------------------------------------------
// Quizzes
// ---------------------------------------------------------------------------
export interface QuizQuestion {
  id: string;
  type?: string;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  acceptedAnswers?: string[];
  matchingPairs?: Array<{ left: string; right: string }>;
  marks?: number;
  explanation?: string;
  imageUrl?: string;
  difficulty?: string;
}

/** Timed attempts are stored with this status from start until submission. */
export const QUIZ_IN_PROGRESS = "in_progress";
/** Allows for network delay when the browser submits at zero. */
export const QUIZ_TIME_GRACE_SECONDS = 30;

export function effectiveMaxAttempts(
  maxAttempts: unknown,
  meta: Record<string, unknown> | null | undefined
): number {
  if (meta?.allowQuizRetakes === false) return 1;
  return Math.max(1, Number(maxAttempts ?? 3));
}

export function quizWindow(
  from: unknown,
  until: unknown,
  now: Date = new Date()
): "not_open" | "open" | "closed" {
  if (from && new Date(from as string | Date) > now) return "not_open";
  if (until && new Date(until as string | Date) < now) return "closed";
  return "open";
}

export function isAttemptExpired(
  elapsedSeconds: number,
  timeLimitMinutes: number | null | undefined
): boolean {
  const limit = Number(timeLimitMinutes ?? 0);
  return limit > 0 && elapsedSeconds > limit * 60 + QUIZ_TIME_GRACE_SECONDS;
}

/**
 * What a learner sees after sending a quiz. The marking guide (right answers and why) comes
 * together with the marks. Staff can hold both until no tries are left or the quiz closes
 * ("show results immediately" off), or never show the guide ("allow answer review" off).
 */
export function quizRelease(input: {
  usedAttempts: number;
  maxAttempts: number;
  window: "not_open" | "open" | "closed";
  showResultsImmediately: boolean;
  allowAnswerReview: boolean;
  gradingStatus?: string | null;
}): { showResults: boolean; showAnswers: boolean } {
  const finished =
    input.usedAttempts > 0 &&
    (input.usedAttempts >= input.maxAttempts || input.window === "closed");
  const showResults =
    input.showResultsImmediately || finished || input.gradingStatus === "graded";
  return {
    showResults,
    showAnswers: input.usedAttempts > 0 && showResults && input.allowAnswerReview,
  };
}

export function gradeQuizQuestion(
  q: QuizQuestion,
  rawAns: unknown
): { correct: boolean; needsManual: boolean } {
  const type = q.type ?? "multiple_choice";
  const text = typeof rawAns === "string" ? rawAns.trim().toLowerCase() : "";
  const accepted = (q.acceptedAnswers ?? []).map((a) => a.trim().toLowerCase());

  if (type === "multiple_choice" || type === "true_false") {
    return {
      correct: typeof rawAns === "number" && rawAns === q.correctIndex,
      needsManual: false,
    };
  }
  if (type === "multi_select") {
    const expected = [...(q.correctIndices ?? [])].sort((a, b) => a - b);
    const selected = Array.isArray(rawAns)
      ? rawAns.map((n) => Number(n)).sort((a, b) => a - b)
      : [];
    return {
      correct:
        expected.length > 0 &&
        expected.length === selected.length &&
        expected.every((v, i) => v === selected[i]),
      needsManual: false,
    };
  }
  if (type === "short_answer" && accepted.length === 0) {
    return { correct: false, needsManual: true };
  }
  if (type === "fill_blank" || type === "short_answer") {
    return { correct: text.length > 0 && accepted.includes(text), needsManual: false };
  }
  if (type === "matching") {
    const pairs = q.matchingPairs ?? [];
    const submitted =
      rawAns && typeof rawAns === "object" ? (rawAns as Record<string, unknown>) : {};
    return {
      correct:
        pairs.length > 0 &&
        pairs.every(
          (p) =>
            String(submitted[p.left] ?? "").trim().toLowerCase() ===
            p.right.trim().toLowerCase()
        ),
      needsManual: false,
    };
  }
  return { correct: false, needsManual: false };
}

export interface QuestionResult {
  questionId: string;
  maxMarks: number;
  /** "waiting": a teacher still has to read it. "checked": a teacher gave the marks. */
  result: "right" | "wrong" | "waiting" | "checked";
  /** Null when not known: only one total is stored for all the answers a teacher reads. */
  marksAwarded: number | null;
}

/** Marks for each question of one sent quiz. */
export function quizQuestionResults(
  questions: QuizQuestion[],
  answers: Record<string, unknown>,
  attempt: { gradingStatus: string; score: number }
): { items: QuestionResult[]; autoScore: number } {
  const rows = questions.map((q) => ({
    q,
    marks: Number(q.marks ?? 1),
    ...gradeQuizQuestion(q, answers[q.id]),
  }));
  const autoScore = rows.reduce((sum, r) => sum + (r.correct ? r.marks : 0), 0);
  const byTeacher = rows.filter((r) => r.needsManual);
  const teacherMax = byTeacher.reduce((sum, r) => sum + r.marks, 0);
  const teacherGave = attempt.score - autoScore;
  const teacherMarks = (marks: number): number | null => {
    if (byTeacher.length === 1 && teacherGave >= 0 && teacherGave <= marks) return teacherGave;
    if (teacherGave === 0) return 0;
    return teacherGave === teacherMax ? marks : null;
  };
  return {
    autoScore,
    items: rows.map(({ q, marks, correct, needsManual }) => {
      if (!needsManual) {
        return {
          questionId: q.id,
          maxMarks: marks,
          result: correct ? "right" : "wrong",
          marksAwarded: correct ? marks : 0,
        };
      }
      const base = { questionId: q.id, maxMarks: marks };
      if (attempt.gradingStatus === "graded") {
        return { ...base, result: "checked", marksAwarded: teacherMarks(marks) };
      }
      return attempt.gradingStatus === "pending_manual"
        ? { ...base, result: "waiting", marksAwarded: null }
        : { ...base, result: "wrong", marksAwarded: 0 };
    }),
  };
}

/** The answers a teacher has to read, with the notes that help to mark them. */
export function teacherMarkedQuestions(questions: QuizQuestion[]) {
  return questions
    .filter((q) => gradeQuizQuestion(q, undefined).needsManual)
    .map((q) => ({
      id: q.id,
      prompt: q.prompt,
      marks: Number(q.marks ?? 1),
      explanation: q.explanation ?? "",
    }));
}

// ---------------------------------------------------------------------------
// Marking guides for assignments
// ---------------------------------------------------------------------------
export interface GuidePart {
  criterion: string;
  maxMarks: number;
  description?: string;
}

/** Fits any kind of work. The same guide is filled in on the staff's assignment form. */
const STANDARD_GUIDE: GuidePart[] = [
  {
    criterion: "Does the whole task",
    maxMarks: 50,
    description: "Every part of the task is answered or done.",
  },
  {
    criterion: "Correct and clear",
    maxMarks: 30,
    description: "The work is right and easy to understand.",
  },
  {
    criterion: "Own work and examples",
    maxMarks: 20,
    description: "The learner uses their own words, ideas or examples.",
  },
];

/** Scales whole marks so that they add up to the total. Every part keeps at least one mark. */
function fitMarks(parts: GuidePart[], total: number): GuidePart[] {
  const sum = parts.reduce((s, p) => s + p.maxMarks, 0);
  if (sum === total || sum <= 0 || parts.length > total) return parts;
  const exact = parts.map((p) => (p.maxMarks / sum) * total);
  const marks = exact.map((m) => Math.max(1, Math.floor(m)));
  let left = total - marks.reduce((s, m) => s + m, 0);
  const byRest = exact.map((m, i) => ({ i, rest: m - Math.floor(m) })).sort((a, b) => b.rest - a.rest);
  for (let n = 0; left > 0; n++, left--) marks[byRest[n % byRest.length]!.i]! += 1;
  while (left < 0) {
    marks[marks.indexOf(Math.max(...marks))]! -= 1;
    left++;
  }
  return parts.map((p, i) => ({ ...p, maxMarks: marks[i]! }));
}

/** The staff's own guide, or the standard one when they wrote none. */
export function assignmentGuide(rubric: unknown, maxScore: unknown): GuidePart[] {
  if (Array.isArray(rubric) && rubric.length > 0) return rubric as GuidePart[];
  const total = Math.max(1, Number(maxScore ?? 100));
  return fitMarks(STANDARD_GUIDE.slice(0, total), total);
}

/** The guide to store: its marks always add up to the marks of the assignment. */
export function savedAssignmentGuide(rubric: unknown, maxScore: number): GuidePart[] {
  return fitMarks(assignmentGuide(rubric, maxScore), maxScore);
}

/** Question as the learner may see it. The answer key is included only when released. */
export function toLearnerQuestion(q: QuizQuestion, showAnswers: boolean) {
  const type = q.type ?? "multiple_choice";
  const pairs = q.matchingPairs ?? [];
  return {
    id: q.id,
    type,
    prompt: q.prompt,
    options: q.options ?? [],
    marks: Number(q.marks ?? 1),
    ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
    ...(type === "matching"
      ? {
          matchingLeft: pairs.map((p) => p.left),
          matchingRightOptions: pairs.map((p) => p.right).sort(),
        }
      : {}),
    ...(showAnswers
      ? {
          correctIndex: q.correctIndex ?? null,
          correctIndices: q.correctIndices ?? null,
          acceptedAnswers: q.acceptedAnswers ?? null,
          matchingPairs: q.matchingPairs ?? null,
          explanation: q.explanation ?? null,
        }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// Course access
// ---------------------------------------------------------------------------
/** SQL expression for the settings of the course a cohort delivers. */
export function cohortCourseMetaSql(cohortAlias: string): string {
  return `(SELECT o.course_meta_json FROM opportunities o WHERE o.id = ${cohortCourseIdSql(cohortAlias)})`;
}

/** When a learner's access ends, or null when the course has no access limit. */
export function accessEndsAt(
  enrolledAt: string | Date | null | undefined,
  meta: Record<string, unknown> | null | undefined
): Date | null {
  const days = Number(meta?.accessDurationDays ?? 0);
  if (!enrolledAt || !(days > 0)) return null;
  return new Date(new Date(enrolledAt).getTime() + days * 86_400_000);
}

export function isAccessExpired(
  enrolledAt: string | Date | null | undefined,
  meta: Record<string, unknown> | null | undefined,
  now: Date = new Date()
): boolean {
  const end = accessEndsAt(enrolledAt, meta);
  return end !== null && end < now;
}

/** Ids of lessons a learner may not open yet: everything after the first unfinished lesson. */
export function lockedLessonIds(
  orderedLessonIds: string[],
  completed: ReadonlySet<string>
): Set<string> {
  const locked = new Set<string>();
  let previousCompleted = true;
  for (const id of orderedLessonIds) {
    if (!previousCompleted && !completed.has(id)) locked.add(id);
    previousCompleted = previousCompleted && completed.has(id);
  }
  return locked;
}

// ---------------------------------------------------------------------------
// Course approval
// ---------------------------------------------------------------------------
export type CoursePublishStatus =
  | "draft"
  | "under_review"
  | "published"
  | "unpublished"
  | "archived";

export type CourseReviewEvent = "submitted" | "approved" | "changes_requested" | "withdrawn";

/** Kept in opportunities.course_meta_json.review; written only by the server. */
export interface CourseReview {
  status: CourseReviewEvent;
  note: string;
  submittedById: string | null;
  submittedByName: string;
  submittedAt: string | null;
  reviewedById: string | null;
  reviewedByName: string;
  reviewedAt: string | null;
}

/** Same reading of a course's publish status everywhere (older rows have no publish_status). */
export function publishStatusSql(alias: string): string {
  return `COALESCE(${alias}.publish_status, CASE WHEN ${alias}.status = 'draft' THEN 'draft' ELSE 'published' END)`;
}

export function canPublishCourses(role: string): boolean {
  return role === "manager" || role === "admin" || role === "super_admin";
}

export function readCourseReview(meta: Record<string, unknown> | null): CourseReview | null {
  const review = meta?.review;
  return review && typeof review === "object" ? (review as CourseReview) : null;
}

/**
 * Checks that this person may move the course to `next` and says which review
 * event it is. Null means a plain status change (unpublish, archive, restore).
 */
export function decideCourseTransition(input: {
  role: string;
  userId: string;
  current: CoursePublishStatus;
  next: CoursePublishStatus;
  submittedById: string | null;
  note: string;
}): CourseReviewEvent | null {
  const { role, current, next } = input;
  const reviewer = canPublishCourses(role);
  if (next === "published") {
    if (!reviewer) {
      throw new ForbiddenError(
        "Only a manager or administrator can publish a course. Submit it for review instead."
      );
    }
    return "approved";
  }
  if (next === "under_review") {
    if (current === "published") {
      throw new ConflictError("This course is already published.");
    }
    return "submitted";
  }
  if (next === "draft" && current === "under_review") {
    if (!reviewer || input.submittedById === input.userId) return "withdrawn";
    if (input.note.trim().length < 5) {
      throw new ValidationError("Tell the coordinator what needs to change.");
    }
    return "changes_requested";
  }
  return null;
}

/** What a plain opportunity save may do to visibility when only `status` is sent. */
export function publishStatusForStatusChange(
  role: string,
  current: CoursePublishStatus,
  status: string
): CoursePublishStatus {
  if (current === "published") return status === "draft" ? "draft" : "published";
  if (status === "draft" || status === "closed") return current;
  return canPublishCourses(role) ? "published" : "under_review";
}
