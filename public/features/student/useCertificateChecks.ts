"use client";

import * as React from "react";
import { toast } from "sonner";
import { isCourseFinished } from "@/features/student/learner-data";
import type { StudentWorkspaceData } from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { runSoon } from "@/lib/utils/run-soon";

export type CourseCheck = Awaited<ReturnType<typeof liveLearningApi.evaluateCourseCompletion>>;

export const isReady = (certificate: { status: string }) =>
  certificate.status === "issued" || certificate.status === "approved";

/**
 * The server gives a certificate as soon as the last work is done. This asks again for finished
 * courses that have none yet, for example a course finished before certificates came by themselves.
 */
export function useCertificateChecks(
  data: StudentWorkspaceData | null,
  reload: (fresh?: boolean) => Promise<void>
) {
  const [results, setResults] = React.useState<Record<string, CourseCheck>>({});
  const [checkingId, setCheckingId] = React.useState<string | null>(null);

  const ask = React.useCallback(
    async (cohortId: string): Promise<boolean> => {
      try {
        const result = await liveLearningApi.evaluateCourseCompletion(cohortId);
        setResults((prev) => ({ ...prev, [cohortId]: result }));
        if (result.justIssued) {
          toast.success("Well done! Your certificate is ready.");
          await reload(true);
        }
        return true;
      } catch {
        return false;
      }
    },
    [reload]
  );

  React.useEffect(() => runSoon(() => {
    if (!data) return;
    const ready = new Set(data.certificates.filter(isReady).map((c) => c.cohortId));
    for (const course of data.enrolledCourses) {
      if (course.certificateEnabled === false || ready.has(course.cohortId)) continue;
      if (isCourseFinished(course)) void ask(course.cohortId);
    }
  }), [data, ask]);

  const check = async (cohortId: string) => {
    setCheckingId(cohortId);
    const ok = await ask(cohortId);
    setCheckingId(null);
    return ok;
  };

  return { results, checkingId, check };
}
