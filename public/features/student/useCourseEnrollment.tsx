"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import type { StudentCatalogCourse } from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";

export function isPaidCourse(course: StudentCatalogCourse): boolean {
  return course.isFree === false && (course.priceAmount ?? 0) > 0;
}

/** Label for the main course button when the learner is not enrolled yet. */
export function enrollLabel(course: StudentCatalogCourse): string {
  return isPaidCourse(course) ? "Apply to Enrol" : "Start Studying";
}

/**
 * Opens a course: continues it when enrolled, sends paid courses to the application
 * form, and asks for confirmation when a course is for girls and young women only.
 */
export function useCourseEnrollment(
  enrolledCohortIds: Set<string>,
  reload: (force?: boolean) => Promise<unknown>
) {
  const router = useRouter();
  const [enrollingId, setEnrollingId] = React.useState<string | null>(null);
  const [toConfirm, setToConfirm] = React.useState<StudentCatalogCourse | null>(null);

  const enroll = async (course: StudentCatalogCourse, confirmEligibility: boolean) => {
    setEnrollingId(course.id);
    try {
      const res = await liveLearningApi.enrollInCourse(course.id, confirmEligibility);
      await invalidateEntityCache("learning");
      await reload(true);
      toast.success(`You are enrolled in "${res.cohortName}". Starting classroom...`);
      router.push(`/applicant/my-courses/${res.cohortId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start this course.");
    } finally {
      setEnrollingId(null);
    }
  };

  const startCourse = async (course: StudentCatalogCourse) => {
    if (course.cohortId && enrolledCohortIds.has(course.cohortId)) {
      router.push(`/applicant/my-courses/${course.cohortId}`);
    } else if (isPaidCourse(course)) {
      router.push(
        `/applicant/applications/new?opportunityId=${encodeURIComponent(course.id)}`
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
      title="Confirm you are eligible"
      description={`"${toConfirm?.title ?? "This course"}" is for girls and young women. Continue only if this applies to you.`}
      confirmLabel="Yes, enrol me"
      onConfirm={async () => {
        if (toConfirm) await enroll(toConfirm, true);
      }}
    />
  );

  return { startCourse, enrollingId, confirmationDialog };
}
