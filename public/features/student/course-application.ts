import { formatDate } from "@/lib/utils/formatters";
import type {
  StudentApplicationItem,
  StudentCatalogCourse,
} from "@/features/student/useStudentWorkspace";

export function isPaidCourse(course: StudentCatalogCourse): boolean {
  return course.isFree === false && (course.priceAmount ?? 0) > 0;
}

/** Paid courses always need an application. Staff choose for the other ones. */
export function mustApply(course: StudentCatalogCourse, guardianConsentMissing: boolean): boolean {
  return guardianConsentMissing || isPaidCourse(course) || course.enrolmentMode !== "instant";
}

/** The learner's application that is still going for a course, if there is one. */
export function currentApplication(
  applications: StudentApplicationItem[],
  courseId: string
): StudentApplicationItem | undefined {
  return applications.find(
    (a) => a.opportunityId === courseId && a.status !== "withdrawn" && a.status !== "rejected"
  );
}

/** Why the learner cannot join now, in plain words, or null when they can. */
export function joinBlock(
  course: StudentCatalogCourse
): { label: string; reason: string } | null {
  switch (course.availability) {
    case "coming_soon":
      return { label: "Coming soon", reason: "This course is not ready yet." };
    case "not_open_yet":
      return { label: "Opens soon", reason: `Opens on ${formatDate(course.opensAt ?? "")}` };
    case "closed":
      return { label: "Closed", reason: "You cannot join this course any more." };
    case "full":
      return { label: "Full", reason: "All places are taken." };
    case "too_young":
    case "too_old":
      return {
        label: `Ages ${course.ageMin}–${course.ageMax}`,
        reason: `This course is for people aged ${course.ageMin} to ${course.ageMax}.`,
      };
    default: {
      const first = (course.requiredCourses ?? []).filter((c) => !c.done);
      if (first.length === 0) return null;
      return {
        label: "Another course first",
        reason: `Finish ${first.map((c) => `"${c.title}"`).join(" and ")} first.`,
      };
    }
  }
}

export function applicationHref(application: StudentApplicationItem): string {
  return application.status === "draft"
    ? `/applicant/applications/new?draftId=${application.id}`
    : `/applicant/applications/${application.id}`;
}

export function applicationAction(application: StudentApplicationItem): string {
  if (application.status === "draft") return "Continue Application";
  if (application.status === "information_required") return "Answer Request";
  return "View Application";
}

export function courseAction(
  course: StudentCatalogCourse,
  applications: StudentApplicationItem[],
  guardianConsentMissing: boolean
): string {
  if (!mustApply(course, guardianConsentMissing)) return "Start Studying";
  const application = currentApplication(applications, course.id);
  return application ? applicationAction(application) : "Apply";
}
