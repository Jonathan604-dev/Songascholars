"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Clock,
  ClipboardList,
  Layers,
  MessageSquare,
  Video,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { CoverFlyerBanner, DEFAULT_COVER_FLYER } from "@/components/shared/CoverFlyerBanner";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { LeaveCourseButton } from "@/features/community/LeaveCourseButton";
import {
  classroomHref,
  countLabel,
  courseStage,
  formatLearningTime,
  onlyTasksLeft,
  workLeft,
  type CourseStage,
} from "@/features/student/learner-data";
import type {
  StudentEnrolledCourse,
  StudentSessionItem,
} from "@/features/student/useStudentWorkspace";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatPersonName } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

const STAGES: Record<CourseStage, { label: string; badge: string; button: string }> = {
  in_progress: { label: "In progress", badge: "bg-[#C26227]", button: "Go on" },
  not_started: { label: "Not started", badge: "bg-slate-700", button: "Start" },
  soon: { label: "Lessons coming soon", badge: "bg-slate-700", button: "Open course" },
  finished: { label: "Finished", badge: "bg-emerald-700", button: "Look again" },
  ended: { label: "Time is over", badge: "bg-[#B91C1C]", button: "Ask for more time" },
};

export function CourseStageBadge({
  course,
  className,
}: {
  course: StudentEnrolledCourse;
  className?: string;
}) {
  const { t } = useLanguage();
  const stage = STAGES[courseStage(course)];
  return <Badge className={cn("text-white", stage.badge, className)}>{t(stage.label)}</Badge>;
}

/** The course to work on now. Shows nothing when all courses are finished or over. */
export function NextForYou({ courses }: { courses: StudentEnrolledCourse[] }) {
  const { t } = useLanguage();
  const course = courses.find((c) => ["in_progress", "not_started"].includes(courseStage(c)));
  if (!course) return null;
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl bg-[#14265B] p-5 text-white md:flex-row md:items-center">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-bold text-[#EF863E]">{t("Next for you")}</p>
        <h2 className="font-serif text-xl font-bold">{course.cohortName}</h2>
        <p className="text-sm text-slate-200">
          {course.nextLessonTitle
            ? t("Next lesson: {0}", course.nextLessonTitle)
            : t("All lessons are finished. Left to do: {0}", workLeft(course))}
        </p>
      </div>
      <PrimaryButton asChild className="shrink-0">
        <Link href={courseHref(course)}>
          <span>{t(courseButtonLabel(course))}</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </PrimaryButton>
    </div>
  );
}

export function courseButtonLabel(course: StudentEnrolledCourse): string {
  return onlyTasksLeft(course) && !course.accessExpired
    ? "Finish my tasks"
    : STAGES[courseStage(course)].button;
}

/** The next unfinished lesson, or the tasks when all lessons are done. */
export function courseHref(course: StudentEnrolledCourse): string {
  if (courseStage(course) === "ended") return "/applicant/messages";
  const href = classroomHref(course);
  return onlyTasksLeft(course) ? `${href}?tab=tasks` : href;
}

const rowClass = "flex items-center gap-1.5 text-xs text-[#64748B] dark:text-slate-400";
const strongClass = "font-semibold text-[#14265B] dark:text-slate-200";

export function MyCourseCard({
  course,
  nextClass,
  review,
  onLeft,
}: {
  course: StudentEnrolledCourse;
  nextClass?: StudentSessionItem;
  /** The review button, for a finished course. */
  review?: React.ReactNode;
  onLeft?: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const stage = courseStage(course);
  const tasks = workLeft(course);
  const teacher = course.mentors[0];

  return (
    <Card className="flex flex-col overflow-hidden border border-[#E5E7EB] bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="relative">
        <CoverFlyerBanner
          src={course.coverImage || DEFAULT_COVER_FLYER}
          alt=""
          size="card"
          className="h-40 rounded-none"
        />
        <Badge variant="orange" className="absolute left-3 top-3">
          {course.programShortName || course.programName}
        </Badge>
        <CourseStageBadge course={course} className="absolute right-3 top-3" />
      </div>

      <CardContent className="flex-1 space-y-3 p-4">
        <h3 className="line-clamp-2 font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
          {course.cohortName}
        </h3>

        {course.totalLessons > 0 ? (
          <div className="space-y-1">
            <div className={cn("flex justify-between text-xs", strongClass)}>
              <span>
                {course.completedLessons}{" "}{t("of")}{" "}{t(countLabel(course.totalLessons, "lesson"))}{" "}{t("finished")}
              </span>
              <span>{course.progressPercent}%</span>
            </div>
            <Progress value={course.progressPercent} aria-label={t("Progress in {0}", course.cohortName)} />
          </div>
        ) : (
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {t("Your teacher has not added lessons yet. You will see them here.")}
          </p>
        )}

        <div className="space-y-1.5">
          {stage !== "ended" && stage !== "finished" && course.nextLessonTitle && (
            <p className={rowClass}>
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" />
              <span className="truncate">
                {t("Next:")}{" "}<span className={strongClass}>{course.nextLessonTitle}</span>
              </span>
            </p>
          )}
          {stage !== "ended" && stage !== "finished" && tasks && (
            <p className={rowClass}>
              <ClipboardList className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" />
              <span>
                {t("To do:")}{" "}<span className={strongClass}>{tasks}</span>
              </span>
            </p>
          )}
          {nextClass && stage !== "ended" && (
            <p className={rowClass}>
              <Video className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" />
              <span>
                {t("Live class:")}{" "}
                <Link href="/applicant/sessions" className={cn(strongClass, "hover:underline")}>
                  {formatDate(nextClass.date)}, {nextClass.startTime.slice(0, 5)}
                </Link>
              </span>
            </p>
          )}
          {teacher && (
            <p className={rowClass}>
              <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" />
              <span className="truncate">
                {t("Teacher:")}{" "}
                <Link
                  href={`/applicant/messages?to=${teacher.id}`}
                  className={cn(strongClass, "hover:underline")}
                >
                  {formatPersonName(teacher.name)}
                </Link>
              </span>
            </p>
          )}
          {course.accessEndsAt && (
            <p className={rowClass}>
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" />
              <span>
                {course.accessExpired ? t("Ended on") : t("Open until")}{" "}
                <span className={strongClass}>{formatDate(course.accessEndsAt)}</span>
              </span>
            </p>
          )}
        </div>

        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#64748B] dark:text-slate-400">
          {Boolean(course.totalChapters) && (
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3.5 w-3.5" />
              {t(countLabel(course.totalChapters ?? 0, "chapter"))}
            </span>
          )}
          {Boolean(course.totalMinutes) && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {formatLearningTime(course.totalMinutes ?? 0)}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" />
            {t("Joined")}{" "}{formatDate(course.enrolledAt)}
          </span>
        </p>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7EB] px-4 py-3 dark:border-slate-800">
        {onLeft && stage !== "finished" && stage !== "ended" && (
          <LeaveCourseButton
            cohortId={course.cohortId}
            courseName={course.cohortName}
            onLeft={onLeft}
          />
        )}
        {stage === "finished" && review}
        {stage === "finished" && (
          <SecondaryButton size="sm" asChild>
            <Link href="/applicant/certificates">
              <Award className="h-3.5 w-3.5 text-[#EF863E]" />
              <span>{t("Certificate")}</span>
            </Link>
          </SecondaryButton>
        )}
        {!(stage === "finished" && course.accessExpired) && (
          <PrimaryButton size="sm" asChild>
            <Link href={courseHref(course)}>
              <span>{t(courseButtonLabel(course))}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </PrimaryButton>
        )}
      </CardFooter>
    </Card>
  );
}
