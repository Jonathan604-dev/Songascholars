import type { ManagedCourseRecord } from "@/features/coordinators/CourseEditorModal";

export interface CourseReview {
  status: "submitted" | "approved" | "changes_requested" | "withdrawn";
  note: string;
  submittedByName: string;
  submittedAt: string | null;
  reviewedByName: string;
  reviewedAt: string | null;
}

export function readCourseReview(
  meta: Record<string, unknown> | null | undefined
): CourseReview | null {
  const review = meta?.review;
  return review && typeof review === "object" ? (review as CourseReview) : null;
}

/** "changes_requested" only while the course is still a draft waiting for those changes. */
export function courseReviewState(
  course: Pick<ManagedCourseRecord, "publishStatus" | "courseMeta">
): "changes_requested" | null {
  return course.publishStatus === "draft" &&
    readCourseReview(course.courseMeta)?.status === "changes_requested"
    ? "changes_requested"
    : null;
}
