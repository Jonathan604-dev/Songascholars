"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, ClipboardCheck, Eye, MessageSquare } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ManagedCourseRecord } from "@/features/coordinators/CourseEditorModal";
import { CourseStructurePreviewModal } from "@/features/coordinators/CourseStructurePreviewModal";
import { courseReviewState, readCourseReview } from "@/features/coordinators/course-review";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { useDepartment } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";
import { useChanged } from "@/lib/hooks/useChanged";

type Tab = "waiting" | "changes" | "all";

const EMPTY_TEXT: Record<Tab, string> = {
  waiting: "No courses are waiting for review.",
  changes: "No courses are waiting for changes from a coordinator.",
  all: "No courses yet.",
};

export function CourseReviewsView({ role }: { role: "manager" | "admin" | "super_admin" }) {
  const user = getActiveDemoUser(useDemoStore());
  const userId = user?.id;
  const linkedCourseId = useSearchParams()?.get("course") ?? null;
  const [courses, setCourses] = React.useState<ManagedCourseRecord[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<Tab>("waiting");
  const [programId, setProgramId] = React.useState("all");
  const [openCourseId, setOpenCourseId] = React.useState<string | null>(linkedCourseId);

  // Opens the course a notification points to, also when this page is already open.
  if (useChanged(linkedCourseId) && linkedCourseId) setOpenCourseId(linkedCourseId);

  const load = React.useCallback(async () => {
    if (!userId) return;
    try {
      const res = await liveCoordinatorApi.getCoursesSummary<{ courses: ManagedCourseRecord[] }>(
        userId,
        true
      );
      setCourses(res.courses ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load courses.");
    }
  }, [userId]);

  React.useEffect(() => {
    const cancelFirst = runSoon(() => void load());
    const stop = subscribeCacheInvalidation((event) => {
      if (event.entity === "opportunities" || event.entity === "programs") void load();
    });
    return () => {
      cancelFirst();
      stop();
    };
  }, [load]);

  const { id: departmentId } = useDepartment();
  const programs = React.useMemo(
    () => Array.from(new Map((courses ?? []).map((c) => [c.programId, c.programName]))),
    [courses]
  );
  const inProgram = (courses ?? []).filter(
    (c) =>
      (!departmentId || c.programId === departmentId) &&
      (programId === "all" || c.programId === programId)
  );
  const groups: Record<Tab, ManagedCourseRecord[]> = {
    waiting: inProgram.filter((c) => c.publishStatus === "under_review"),
    changes: inProgram.filter((c) => courseReviewState(c) === "changes_requested"),
    all: inProgram,
  };
  const published = inProgram.filter((c) => c.publishStatus === "published").length;

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Course Reviews">
        <div className="space-y-6">
          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-[10px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { label: "Waiting for review", value: groups.waiting.length, icon: ClipboardCheck },
              { label: "Changes requested", value: groups.changes.length, icon: MessageSquare },
              { label: "Open to students", value: published, icon: CheckCircle2 },
            ].map((stat) => (
              <Card key={stat.label}>
                <CardContent className="flex items-center justify-between gap-2 p-4">
                  <div>
                    <p className="text-xs font-semibold text-[#64748B]">{stat.label}</p>
                    {courses ? (
                      <p className="mt-1 font-serif text-2xl font-bold text-[#14265B] dark:text-slate-100">
                        {stat.value}
                      </p>
                    ) : (
                      <Skeleton className="mt-1 h-8 w-12" />
                    )}
                  </div>
                  <stat.icon className="h-5 w-5 text-[#EF863E]" />
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: "waiting", label: "Waiting for review" },
                  { key: "changes", label: "Changes requested" },
                  { key: "all", label: "All courses" },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-bold transition-colors",
                    tab === t.key
                      ? "border-[#14265B] bg-[#14265B] text-white"
                      : "border-[#E5E7EB] bg-white text-[#1E293B] hover:bg-[#F5F6FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {role === "manager" && programs.length > 1 && (
              <label className="flex items-center gap-2 text-xs font-semibold text-[#475569] dark:text-slate-300">
                Program
                <select
                  value={programId}
                  onChange={(e) => setProgramId(e.target.value)}
                  className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="all">All programs</option>
                  {programs.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {!courses ? (
            !error && (
              <div className="space-y-3" aria-busy="true">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-xl" />
                ))}
              </div>
            )
          ) : groups[tab].length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-[#64748B]">
                {EMPTY_TEXT[tab]}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {groups[tab].map((course) => {
                const review = readCourseReview(course.courseMeta);
                const isWaiting = course.publishStatus === "under_review";
                const ActionButton = isWaiting ? PrimaryButton : SecondaryButton;
                return (
                  <Card key={course.id}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-serif text-base font-bold text-[#14265B] dark:text-slate-100">
                            {course.title}
                          </h3>
                          <StatusBadge status={course.publishStatus} />
                        </div>
                        <p className="text-xs text-[#64748B]">
                          {course.programName}
                          {isWaiting && review?.submittedAt
                            ? `, submitted ${review.submittedByName ? `by ${review.submittedByName} ` : ""}on ${formatDate(review.submittedAt)}`
                            : ""}
                        </p>
                        {review?.note && course.publishStatus !== "published" && (
                          <p className="text-xs text-[#C26227] dark:text-orange-300">
                            {isWaiting ? "Last comment" : "Comment"}: {review.note}
                          </p>
                        )}
                      </div>
                      <ActionButton
                        type="button"
                        size="sm"
                        onClick={() => setOpenCourseId(course.id)}
                      >
                        <Eye className="h-4 w-4" />
                        <span>{isWaiting ? "Being checked" : "Open"}</span>
                      </ActionButton>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <CourseStructurePreviewModal
          open={Boolean(openCourseId)}
          onOpenChange={(open) => !open && setOpenCourseId(null)}
          courseId={openCourseId}
          onStatusChanged={load}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
