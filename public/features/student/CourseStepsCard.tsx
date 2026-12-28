"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleSlash,
  Hourglass,
  Lock,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { courseSteps, type CourseStep } from "@/features/student/course-steps";
import { countLabel, courseStage, isCourseFinished } from "@/features/student/learner-data";
import {
  CourseStageBadge,
  courseButtonLabel,
  courseHref,
} from "@/features/student/MyCourseCard";
import type {
  StudentEnrolledCourse,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

const STEP_STATES: Record<
  CourseStep["state"],
  { label: string; icon: typeof Circle; color: string }
> = {
  done: { label: "Done", icon: CheckCircle2, color: "text-emerald-700 dark:text-emerald-400" },
  open: { label: "To do", icon: Circle, color: "text-[#EF863E]" },
  waiting: { label: "Sent", icon: Hourglass, color: "text-[#14265B] dark:text-slate-200" },
  locked: { label: "Locked", icon: Lock, color: "text-[#64748B] dark:text-slate-400" },
  closed: { label: "Closed", icon: CircleSlash, color: "text-[#64748B] dark:text-slate-400" },
};

const mutedClass = "text-xs text-[#64748B] dark:text-slate-400";

/** One course as a list of steps, from the first lesson to the certificate. */
export function CourseStepsCard({
  course,
  data,
  startOpen,
}: {
  course: StudentEnrolledCourse;
  data: StudentWorkspaceData;
  startOpen: boolean;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(startOpen);
  const listId = React.useId();
  const groups = courseSteps(data, course);
  const steps = groups.flatMap((g) => g.steps);
  const doneCount = steps.filter((s) => s.state === "done" || s.state === "waiting").length;
  const nextStep = steps.find((s) => s.state === "open");
  const hasLocked = steps.some((s) => s.kind === "lesson" && s.state === "locked");
  const stage = courseStage(course);
  const givesCertificate =
    data.catalogCourses.find((c) => c.id === course.courseId)?.certificateEnabled !== false;
  const certificateReady = ["issued", "approved"].includes(course.certificateStatus ?? "");

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="orange">{course.programShortName || course.programName}</Badge>
              <CourseStageBadge course={course} />
            </div>
            <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
              {course.cohortName}
            </h3>
          </div>
          {!(stage === "finished" && course.accessExpired) && (
            <PrimaryButton size="sm" asChild>
              <Link href={courseHref(course)}>
                <span>{t(courseButtonLabel(course))}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PrimaryButton>
          )}
        </div>

        {steps.length === 0 ? (
          <p className={mutedClass}>
            {t("Your teacher has not added lessons yet. You will see them here.")}
          </p>
        ) : (
          <>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-[#14265B] dark:text-slate-200">
                <span>
                  {doneCount}{" "}{t("of")}{" "}{t(countLabel(steps.length, "step"))}{" "}{t("done")}
                </span>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={listId}
                  onClick={() => setOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[#C26227] hover:underline dark:text-[#EF863E]"
                >
                  <span>{open ? t("Hide steps") : t("Show steps")}</span>
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
                  />
                </button>
              </div>
              <Progress
                value={Math.round((doneCount / steps.length) * 100)}
                aria-label={t("Steps done in {0}", course.cohortName)}
              />
            </div>

            {open && (
              <div id={listId} className="space-y-4">
                {groups.map((group) => (
                  <section key={group.key} className="space-y-2">
                    <h4 className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                      {t(group.title)}
                    </h4>
                    <ol className="space-y-2">
                      {group.steps.map((step) => (
                        <StepRow
                          key={`${step.kind}-${step.id}`}
                          step={step}
                          isNext={step === nextStep}
                        />
                      ))}
                    </ol>
                  </section>
                ))}
                {hasLocked && (
                  <p className={mutedClass}>
                    {t("A locked lesson opens when you finish the lesson before it.")}
                  </p>
                )}
                {givesCertificate && (
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E5E7EB] pt-4 dark:border-slate-700">
                    <Award
                      className={cn(
                        "h-5 w-5 shrink-0",
                        certificateReady ? "text-[#EF863E]" : "text-[#94A3B8]"
                      )}
                    />
                    <p className="min-w-0 flex-1 text-sm font-semibold text-[#14265B] dark:text-slate-100">
                      {certificateReady
                        ? t("Your certificate is ready")
                        : isCourseFinished(course)
                          ? t("You finished this course. You can ask for your certificate.")
                          : t("Last step: your certificate")}
                    </p>
                    {(certificateReady || isCourseFinished(course)) && (
                      <SecondaryButton size="sm" asChild>
                        <Link href="/applicant/certificates">{t("See certificate")}</Link>
                      </SecondaryButton>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function StepRow({ step, isNext }: { step: CourseStep; isNext: boolean }) {
  const { t } = useLanguage();
  const { label, icon: Icon, color } = STEP_STATES[step.state];
  return (
    <li
      aria-current={isNext ? "step" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg border px-3 py-2.5",
        isNext ? "border-[#EF863E]" : "border-[#E5E7EB] dark:border-slate-700"
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", color)} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">{step.title}</p>
        <p className={mutedClass}>{t(step.detail)}</p>
      </div>
      {step.href ? (
        <Link
          href={step.href}
          aria-label={`${step.action}: ${step.title}`}
          className="inline-flex shrink-0 items-center text-xs font-bold text-[#C26227] hover:underline pointer-coarse:min-h-10 pointer-coarse:pl-3 dark:text-[#EF863E]"
        >
          {t(step.action)}
        </Link>
      ) : (
        <span className={cn("shrink-0 font-semibold", mutedClass)}>{t(label)}</span>
      )}
    </li>
  );
}
