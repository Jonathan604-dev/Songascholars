"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Eye,
  Globe,
  MapPin,
  PlayCircle,
  Search,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStudentWorkspace,
  type StudentCatalogCourse,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDate } from "@/lib/utils/formatters";

function CatalogSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-14 w-full rounded-[10px]" />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="overflow-hidden">
            <Skeleton className="h-44 w-full rounded-none" />
            <CardContent className="space-y-2 pt-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-12 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function ApplicantCoursesPage() {
  const router = useRouter();
  const { data, loading, reload } = useStudentWorkspace();

  const [search, setSearch] = React.useState("");
  const [programFilter, setProgramFilter] = React.useState("all");
  const [modeFilter, setModeFilter] = React.useState("all");
  const [detailsCourse, setDetailsCourse] =
    React.useState<StudentCatalogCourse | null>(null);
  const [enrollingId, setEnrollingId] = React.useState<string | null>(null);

  const enrolledCohortIds = React.useMemo(
    () => new Set((data?.enrolledCourses ?? []).map((c) => c.cohortId)),
    [data?.enrolledCourses]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.catalogCourses ?? [])
      .filter((c) =>
        programFilter === "all" ? true : c.programSlug === programFilter
      )
      .filter((c) => (modeFilter === "all" ? true : c.mode === modeFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          c.programName.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      });
  }, [data?.catalogCourses, programFilter, modeFilter, search]);

  const handleStartStudying = async (course: StudentCatalogCourse) => {
    if (course.cohortId && enrolledCohortIds.has(course.cohortId)) {
      router.push(`/applicant/my-courses/${course.cohortId}`);
      return;
    }

    setEnrollingId(course.id);
    try {
      const res = await liveLearningApi.enrollInCourse(course.id);
      await invalidateEntityCache("learning");
      await reload(true);
      toast.success(`You are enrolled in "${res.cohortName}". Starting classroom...`);
      setDetailsCourse(null);
      router.push(`/applicant/my-courses/${res.cohortId}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start this course."
      );
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Browse Courses">
        {loading && !data ? (
          <CatalogSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search courses or programs..."
                  className="pl-9"
                />
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                <Select value={programFilter} onValueChange={setProgramFilter}>
                  <SelectTrigger className="w-full sm:w-[210px]">
                    <SelectValue placeholder="All Programs" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Programs</SelectItem>
                    <SelectItem value="leadership-academy">
                      Songa Leadership Academy
                    </SelectItem>
                    <SelectItem value="girls-initiative">
                      Songa Girls Initiative
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select value={modeFilter} onValueChange={setModeFilter}>
                  <SelectTrigger className="w-full sm:w-[155px]">
                    <SelectValue placeholder="All Modes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Modes</SelectItem>
                    <SelectItem value="in_person">In person</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Course Cards */}
            {filtered.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <BookOpen className="mb-3 h-8 w-8 text-[#94A3B8]" />
                  <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    No courses match your filters
                  </h3>
                  <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
                    Try clearing your search or switching program filter.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((course) => {
                  const isEnrolled = Boolean(
                    course.cohortId && enrolledCohortIds.has(course.cohortId)
                  );
                  const isBusy = enrollingId === course.id;

                  return (
                    <Card
                      key={course.id}
                      className="flex flex-col overflow-hidden border-[#E5E7EB] dark:border-slate-800"
                    >
                      <CoverFlyerBanner
                        src={course.coverImage || DEFAULT_COVER_FLYER}
                        alt={course.title}
                        size="card"
                        className="h-44 rounded-none"
                      />
                      <CardContent className="flex-1 space-y-2.5 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="orange">
                            {course.programShortName}
                          </Badge>
                          {isEnrolled ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              Enrolled
                            </Badge>
                          ) : (
                            <StatusBadge status={course.status} />
                          )}
                        </div>
                        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                          {course.title}
                        </h3>
                        <p className="line-clamp-3 text-sm text-[#475569] dark:text-slate-300">
                          {course.summary}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[#64748B] dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            {course.mode === "online" ? (
                              <Globe className="h-3.5 w-3.5" />
                            ) : (
                              <MapPin className="h-3.5 w-3.5" />
                            )}
                            {course.location}
                          </span>
                          {course.deadline && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {formatDate(course.deadline)}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            Ages {course.ageMin}–{course.ageMax}
                          </span>
                        </div>
                      </CardContent>
                      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] dark:border-slate-800 pt-3">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={() => setDetailsCourse(course)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Details</span>
                        </SecondaryButton>

                        {isEnrolled && course.cohortId ? (
                          <PrimaryButton size="sm" asChild>
                            <Link
                              href={`/applicant/my-courses/${course.cohortId}`}
                            >
                              <span>Continue Studying</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </PrimaryButton>
                        ) : (
                          <PrimaryButton
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleStartStudying(course)}
                            className="gap-1.5"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            <span>
                              {isBusy ? "Starting..." : "Start Studying"}
                            </span>
                          </PrimaryButton>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Course Details Modal */}
        <Dialog
          open={Boolean(detailsCourse)}
          onOpenChange={(open) => !open && setDetailsCourse(null)}
        >
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
            {detailsCourse && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-[#14265B] dark:text-slate-100">
                    {detailsCourse.title}
                  </DialogTitle>
                  <DialogDescription>
                    {detailsCourse.programName} · {detailsCourse.category} ·{" "}
                    {detailsCourse.location}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <CoverFlyerBanner
                    src={detailsCourse.coverImage || DEFAULT_COVER_FLYER}
                    alt={detailsCourse.title}
                    size="modal"
                  />
                  <p className="text-sm leading-relaxed text-[#334155] dark:text-slate-200">
                    {detailsCourse.description || detailsCourse.summary}
                  </p>
                  {detailsCourse.benefits.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        What You Will Gain
                      </h4>
                      <ul className="space-y-1 text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.benefits.map((b, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {detailsCourse.eligibility.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        Eligibility
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.eligibility.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {detailsCourse.requirements.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        Requirements
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.requirements.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <SecondaryButton
                      type="button"
                      size="sm"
                      onClick={() => setDetailsCourse(null)}
                    >
                      Close
                    </SecondaryButton>
                    <PrimaryButton
                      type="button"
                      size="sm"
                      disabled={enrollingId === detailsCourse.id}
                      onClick={() => void handleStartStudying(detailsCourse)}
                      className="gap-1.5"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      <span>
                        {detailsCourse.cohortId &&
                        enrolledCohortIds.has(detailsCourse.cohortId)
                          ? "Continue Studying"
                          : enrollingId === detailsCourse.id
                          ? "Starting..."
                          : "Start Studying"}
                      </span>
                    </PrimaryButton>
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
