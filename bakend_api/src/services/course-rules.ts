// Shared course rules: which course a cohort delivers, who may self-enrol, and how quizzes are graded and released.
import { ConflictError, ValidationError } from "../utils/errors.js";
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

export function assertCanSelfEnroll(
  course: EnrollableCourse,
  learner: { dateOfBirth: string | Date | null; declaredGender: string | null },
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
 * Answers are released only once they can no longer help: no attempts left, or the quiz closed.
 * Results are also held until then when "Show results immediately" is off.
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
  return {
    showResults:
      input.showResultsImmediately || finished || input.gradingStatus === "graded",
    showAnswers: finished && input.allowAnswerReview,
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
