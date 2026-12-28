"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import {
  applicationHref,
  courseAction,
  currentApplication,
  mustApply,
} from "@/features/student/course-application";
import { classroomHref } from "@/features/student/learner-data";
import type {
  StudentCatalogCourse,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { useLanguage } from "@/lib/i18n/useLanguage";

/**
 * Opens a course: continues it when enrolled, goes to the application when the course
 * needs one, and otherwise starts it. Courses for girls and young women ask first.
 */
export function useCourseEnrollment(
  data: StudentWorkspaceData | null,
  reload: (force?: boolean) => Promise<unknown>
) {
  const { t } = useLanguage();
  const router = useRouter();
  const applications = data?.applications ?? [];
  const guardianConsentMissing = data?.guardianConsentMissing === true;
  const [enrollingId, setEnrollingId] = React.useState<string | null>(null);
  const [toConfirm, setToConfirm] = React.useState<StudentCatalogCourse | null>(null);

  const enroll = async (course: StudentCatalogCourse, confirmEligibility: boolean) => {
    setEnrollingId(course.id);
    try {
      const res = await liveLearningApi.enrollInCourse(course.id, confirmEligibility);
      await invalidateEntityCache("learning");
      await reload(true);
      toast.success(t("You joined \"{0}\".", course.title));
      router.push(`/applicant/my-courses/${res.cohortId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not start this course."));
    } finally {
      setEnrollingId(null);
    }
  };

  const startCourse = async (course: StudentCatalogCourse) => {
    const joined = data?.enrolledCourses.find((c) => c.cohortId === course.cohortId);
    if (joined) {
      router.push(classroomHref(joined));
    } else if (mustApply(course, guardianConsentMissing)) {
      const application = currentApplication(applications, course.id);
      router.push(
        application
          ? applicationHref(application)
          : `/applicant/applications/new?opportunityId=${encodeURIComponent(course.id)}`
      );
    } else if (course.genderFocus === "female") {
      setToConfirm(course);
    } else {
      await enroll(course, false);
    }
  };

  const confirmationDialog = (
    <ConfirmationDialog
      open={Boolean(toConfirm)}
      onOpenChange={(open) => !open && setToConfirm(null)}
      title={t("Is this course for you?")}
      description={t("\"{0}\" is for girls and young women. Continue only if this applies to you.", toConfirm?.title ?? "This course")}
      confirmLabel={t("Yes, start")}
      onConfirm={async () => {
        if (toConfirm) await enroll(toConfirm, true);
      }}
    />
  );

  /** Label for the main course button when the learner is not enrolled yet. */
  const actionLabel = (course: StudentCatalogCourse) =>
    courseAction(course, applications, guardianConsentMissing);

  return { startCourse, actionLabel, enrollingId, confirmationDialog };
}
