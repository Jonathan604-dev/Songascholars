"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  livePublicApi,
  type CourseLessonItem,
  type PublicCourseItem,
} from "@/lib/api/live-services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function ApplicantCourseStudyPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug ?? "");
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [course, setCourse] = React.useState<PublicCourseItem | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [completedIds, setCompletedIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    livePublicApi
      .getOpportunityBySlug(slug)
      .then((res) => {
        if (cancelled) return;
        setCourse(res);
        if (user?.id && res?.id && typeof window !== "undefined") {
          try {
            const raw = window.localStorage.getItem(
              `songa-course-progress:${user.id}:${res.id}`
            );
            const parsed = raw ? JSON.parse(raw) : [];
            if (Array.isArray(parsed)) setCompletedIds(parsed);
          } catch {
            // Ignore storage errors
          }
        }
      })
      .catch(() => {
        if (!cancelled) setCourse(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, user?.id]);

  const lessons: CourseLessonItem[] = React.useMemo(() => {
    if (!course) return [];
    if (Array.isArray(course.lessons) && course.lessons.length > 0) {
      return course.lessons;
    }
    // Fallback single overview module from the course's real Neon description
    return [
      {
        id: "overview-module",
        title: "Course Overview & Study Guide",
        duration: "Self-paced",
        content: course.description || course.summary,
      },
    ];
  }, [course]);

  const activeLesson = lessons[activeIndex] ?? lessons[0];
  const progressPct =
    lessons.length > 0
      ? Math.round((completedIds.length / lessons.length) * 100)
      : 0;

  const toggleLessonComplete = (lessonId: string) => {
    if (!course || !user?.id) return;
    setCompletedIds((prev) => {
      const exists = prev.includes(lessonId);
      const next = exists
        ? prev.filter((id) => id !== lessonId)
        : [...prev, lessonId];
      try {
        window.localStorage.setItem(
          `songa-course-progress:${user.id}:${course.id}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage errors
      }
      toast.success(
        exists ? "Lesson unmarked." : "Lesson marked as completed!"
      );
      return next;
    });
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell
        role="applicant"
        pageTitle={course?.title ?? "Study Course Online"}
      >
        {loading ? (
          <div className="space-y-6">
            <Skeleton className="h-56 w-full rounded-[16px]" />
            <div className="grid gap-6 lg:grid-cols-12">
              <Skeleton className="lg:col-span-4 h-72 rounded-[12px]" />
              <Skeleton className="lg:col-span-8 h-72 rounded-[12px]" />
            </div>
          </div>
        ) : !course ? (
          <Card>
            <CardContent className="p-8 text-center space-y-3">
              <h2 className="font-serif text-xl font-bold text-[#14265B]">
                Course not found
              </h2>
              <p className="text-sm text-[#64748B]">
                This course may have been archived or unpublished.
              </p>
              <SecondaryButton size="sm" asChild>
                <Link href="/applicant/courses">
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Back to Courses
                </Link>
              </SecondaryButton>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Top Back & Progress Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SecondaryButton size="sm" asChild>
                <Link href="/applicant/courses">
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  All Courses
                </Link>
              </SecondaryButton>

              <div className="flex items-center gap-3 text-xs font-bold text-[#14265B]">
                <span>
                  {completedIds.length} / {lessons.length} modules completed (
                  {progressPct}%)
                </span>
                <div className="h-2 w-32 rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className="h-full bg-[#EF863E]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Course Header Banner */}
            <Card className="overflow-hidden border-t-4 border-t-[#EF863E]">
              <CoverFlyerBanner
                src={course.cover_image_url}
                alt={course.title}
                size="modal"
                topLeftSlot={
                  <span className="rounded-full bg-[#14265B] px-3 py-1 text-xs font-bold text-white">
                    {course.category}
                  </span>
                }
              />
              <CardHeader className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{course.program_name}</Badge>
                  <StatusBadge status={course.status} />
                </div>
                <CardTitle className="text-2xl text-[#14265B]">
                  {course.title}
                </CardTitle>
                <p className="text-sm text-[#475569]">{course.summary}</p>
                <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#64748B]">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                    {course.location} ({course.mode.replace("_", " ")})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                    Application deadline: {formatDate(course.deadline)}
                  </span>
                </div>
              </CardHeader>
            </Card>

            {/* Interactive Online Classroom */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Lesson Sidebar */}
              <Card className="lg:col-span-4 h-fit">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#EF863E]" />
                    Course Modules ({lessons.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {lessons.map((lesson, idx) => {
                    const done = completedIds.includes(lesson.id);
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        className={`w-full text-left flex items-start gap-2.5 rounded-[10px] border p-3 transition-colors ${
                          isActive
                            ? "border-[#14265B] bg-[#EEF2FF]"
                            : "border-[#E5E7EB] bg-white hover:bg-[#F8FAFC]"
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#14265B] leading-snug">
                            {lesson.title}
                          </p>
                          {lesson.duration && (
                            <p className="mt-0.5 text-[11px] text-[#64748B] flex items-center gap-1">
                              <Clock className="h-3 w-3 text-[#EF863E]" />
                              {lesson.duration}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </CardContent>
              </Card>

              {/* Main Lesson Content Reader */}
              <Card className="lg:col-span-8">
                <CardHeader className="border-b border-[#E5E7EB]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9702A]">
                        Module {activeIndex + 1} of {lessons.length}
                      </p>
                      <CardTitle className="text-xl text-[#14265B]">
                        {activeLesson?.title}
                      </CardTitle>
                    </div>
                    {activeLesson?.duration && (
                      <Badge variant="outline" className="text-xs">
                        <Clock className="mr-1 h-3 w-3 text-[#EF863E]" />
                        {activeLesson.duration}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                  <div className="whitespace-pre-line text-sm leading-relaxed text-[#1E293B]">
                    {activeLesson?.content}
                  </div>

                  {activeLesson?.resourceUrl && (
                    <div className="rounded-[10px] border border-[#14265B]/15 bg-[#F8FAFC] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#14265B]">
                          Attached Study Resource
                        </p>
                        <p className="text-xs text-[#64748B] break-all">
                          {activeLesson.resourceUrl}
                        </p>
                      </div>
                      <Button type="button" size="sm" variant="outline" asChild>
                        <a
                          href={activeLesson.resourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                          Open Resource
                        </a>
                      </Button>
                    </div>
                  )}

                  {/* Lesson Action Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={activeIndex === 0}
                      onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                      Previous Module
                    </Button>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeLesson && (
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => toggleLessonComplete(activeLesson.id)}
                        >
                          <CheckCircle2 className="mr-1.5 h-4 w-4" />
                          {completedIds.includes(activeLesson.id)
                            ? "Completed"
                            : "Mark Lesson Complete"}
                        </PrimaryButton>
                      )}
                      {activeIndex < lessons.length - 1 && (
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={() =>
                            setActiveIndex((i) =>
                              Math.min(lessons.length - 1, i + 1)
                            )
                          }
                        >
                          Next Module
                          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                        </SecondaryButton>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
