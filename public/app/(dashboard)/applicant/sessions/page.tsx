"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarClock,
  CalendarDays,
  Clock,
  List,
  MapPin,
  PlayCircle,
  Search,
  UserCheck,
  Video,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { CalendarView } from "@/components/shared/CalendarView";
import { ErrorState } from "@/components/shared/States";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ClassFeedback } from "@/features/community/ClassFeedback";
import { useMyCommunity } from "@/features/community/useMyCommunity";
import { StudentClassActions } from "@/features/live-classes/StudentClassActions";
import {
  classDayLabel,
  classStatus,
  classroomHref,
  isClassNow,
  isUpcomingClass,
} from "@/features/student/learner-data";
import {
  useStudentWorkspace,
  type StudentSessionItem,
  type StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { cn } from "@/lib/utils/cn";
import { formatPersonName } from "@/lib/utils/formatters";
import { useNow } from "@/lib/utils/use-now";
import { useLanguage } from "@/lib/i18n/useLanguage";

type ClassGroup = "coming" | "past" | "cancelled";
const GROUP_LABELS: Record<ClassGroup, string> = {
  coming: "Coming",
  past: "Finished",
  cancelled: "Cancelled",
};

const ATTENDANCE: Record<string, string> = {
  present: "You were there",
  late: "You came late",
  absent: "You were absent",
  excused: "You were excused",
};

interface ClassView {
  item: StudentSessionItem;
  group: ClassGroup;
  now: boolean;
  /** What the teacher marked for this learner, or null. */
  attendance: string | null;
  /** The learner's time in the course is over. */
  courseEnded: boolean;
}

function listClasses(data: StudentWorkspaceData, now: Date): ClassView[] {
  const attendance = new Map(data.attendanceRecords.map((r) => [r.sessionId, r.status]));
  const ended = new Set(
    data.enrolledCourses.filter((c) => c.accessExpired).map((c) => c.cohortId)
  );
  const all = data.sessions.map((item) => ({
    item,
    group: (isUpcomingClass(item, now)
      ? "coming"
      : classStatus(item, now) === "cancelled"
        ? "cancelled"
        : "past") as ClassGroup,
    now: isClassNow(item, now),
    attendance: attendance.get(item.id) ?? null,
    courseEnded: ended.has(item.cohortId),
  }));
  // Coming classes first (soonest on top), then the others (latest on top).
  return [
    ...all.filter((c) => c.group === "coming"),
    ...all.filter((c) => c.group !== "coming").reverse(),
  ];
}

function ClassBadge({ view }: { view: ClassView }) {
  const { t } = useLanguage();
  const [label, variant]: [string, BadgeProps["variant"]] = view.now
    ? ["Happening now", "success"]
    : view.group === "cancelled"
      ? ["Cancelled", "danger"]
      : view.group === "past"
        ? ["Finished", "neutral"]
        : view.item.status === "rescheduled"
          ? ["New date", "orange"]
          : ["Planned", "info"];
  return <Badge variant={variant}>{t(label)}</Badge>;
}

/** Learners who were in a finished class can say how it was. */
const canGiveFeedback = (c: ClassView) =>
  c.group === "past" && !c.courseEnded && !["absent", "excused"].includes(c.attendance ?? "");

const mutedClass = "text-xs text-[#64748B] dark:text-slate-400";

function ClassDetails({ view, now }: { view: ClassView; now: Date }) {
  const { t } = useLanguage();
  const { item: s } = view;
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <ClassBadge view={view} />
        <Link
          href={classroomHref({ cohortId: s.cohortId, nextLessonId: null })}
          className="inline-flex items-center text-xs font-semibold text-[#C26227] hover:underline pointer-coarse:min-h-8 dark:text-[#EF863E]"
        >
          {s.cohortName}
        </Link>
      </div>
      <p className="font-serif text-base font-bold text-[#14265B] dark:text-slate-100">{s.title}</p>
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1", mutedClass)}>
        <span className="inline-flex items-center gap-1 font-semibold text-[#14265B] dark:text-slate-200">
          <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
          {t(classDayLabel(s.date, now))}, {s.startTime.slice(0, 5)}–{s.endTime.slice(0, 5)}
        </span>
        {s.location && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            {s.location}
          </span>
        )}
        {s.trainerName && (
          <span className="inline-flex items-center gap-1">
            <UserCheck className="h-3.5 w-3.5" />
            {formatPersonName(s.trainerName)}
          </span>
        )}
      </div>
      {s.rescheduleReason && (s.status === "rescheduled" || s.status === "cancelled") && (
        <p className={mutedClass}>
          {s.status === "cancelled" ? t("Why it was cancelled") : t("Why it was moved")}:{" "}
          {s.rescheduleReason}
        </p>
      )}
      {view.attendance && ATTENDANCE[view.attendance] && (
        <p className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
          {t(ATTENDANCE[view.attendance])}
        </p>
      )}
      {view.courseEnded && view.group === "coming" && (
        <p className={mutedClass}>{t("Your time in this course is over, so you cannot join.")}</p>
      )}
    </div>
  );
}

function ClassesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}

export default function ApplicantSessionsPage() {
  const { t: tr } = useLanguage();
  const { data, loading, error, reload } = useStudentWorkspace();
  const now = useNow();
  const community = useMyCommunity();
  const [view, setView] = React.useState<"list" | "calendar">("list");
  const [courseFilter, setCourseFilter] = React.useState("all");
  const [group, setGroup] = React.useState<"all" | ClassGroup>("all");
  const [search, setSearch] = React.useState("");
  // Kept by id, so the window follows live changes to the class.
  const [openId, setOpenId] = React.useState<string | null>(null);

  const classes = data ? listClasses(data, now) : [];
  const countOf = (g: ClassGroup) => classes.filter((c) => c.group === g).length;
  const marked = classes.filter((c) => c.attendance);
  const attended = marked.filter((c) => ["present", "late"].includes(c.attendance ?? ""));
  const nextClass = classes.find((c) => c.group === "coming" && !c.courseEnded);
  const opened = classes.find((c) => c.item.id === openId) ?? null;
  const courses = data?.enrolledCourses ?? [];

  const feedbackFor = (c: ClassView) =>
    canGiveFeedback(c) && community.data ? (
      <ClassFeedback
        session={c.item}
        given={community.data.classFeedback.find((f) => f.sessionId === c.item.id)}
        onSaved={() => community.reload()}
      />
    ) : null;

  const words = search.trim().toLowerCase();
  const filtered = classes.filter(
    ({ item: s, group: g }) =>
      (courseFilter === "all" || s.cohortId === courseFilter) &&
      (group === "all" || g === group) &&
      [s.title, s.cohortName, s.location, s.trainerName].some((text) =>
        text.toLowerCase().includes(words)
      )
  );

  const kpiCards = [
    { label: "Coming", value: countOf("coming"), icon: CalendarClock },
    { label: "Finished", value: countOf("past"), icon: CalendarDays },
    {
      label: "Classes I joined",
      value: marked.length > 0 ? `${attended.length} of ${marked.length}` : "0",
      icon: UserCheck,
    },
    {
      label: "Recordings",
      value: classes.filter((c) => c.item.live?.recordingUrl).length,
      icon: PlayCircle,
    },
  ];
  const tabs = [
    { id: "all" as const, label: "All", count: classes.length },
    ...(Object.keys(GROUP_LABELS) as ClassGroup[])
      .map((id) => ({ id, label: GROUP_LABELS[id], count: countOf(id) }))
      // Keep the chosen tab when a live update empties it.
      .filter((t) => t.count > 0 || t.id === group),
  ];
  const toggleClass = (active: boolean) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
      active
        ? "border-[#14265B] bg-[#14265B] text-white dark:border-[#EF863E]"
        : "border-[#E5E7EB] bg-white text-[#14265B] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    );

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={tr("Live Classes")}>
        {loading && !data ? (
          <ClassesSkeleton />
        ) : !data ? (
          <ErrorState
            title={tr("Could not load your classes")}
            message={tr(error) ?? tr("Check your internet and try again.")}
            onRetry={() => void reload(true)}
          />
        ) : classes.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-14 text-center">
              <Video className="mb-3 h-10 w-10 text-[#94A3B8]" />
              <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                {tr("No live classes yet")}
              </h2>
              <p className="mb-4 mt-1 max-w-md text-sm text-[#64748B] dark:text-slate-400">
                {courses.length > 0
                  ? tr("When your teacher plans one, it will show here.")
                  : tr("Join a course first. Its live classes will show here.")}
              </p>
              <PrimaryButton size="sm" asChild>
                <Link href={courses.length > 0 ? "/applicant/my-courses" : "/applicant/courses"}>
                  {courses.length > 0 ? tr("Go to My Courses") : tr("Browse Courses")}
                </Link>
              </PrimaryButton>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {kpiCards.map(({ label, value, icon: Icon }) => (
                <Card key={label}>
                  <CardContent className="space-y-1.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                        {tr(label)}
                      </span>
                      <Icon className="h-4 w-4 shrink-0 text-[#EF863E]" />
                    </div>
                    <p className="text-2xl font-bold text-[#14265B] dark:text-slate-100">{value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {nextClass && (
              <section aria-labelledby="next-class" className="space-y-2">
                <h2
                  id="next-class"
                  className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100"
                >
                  {nextClass.now ? tr("Your class is on now") : tr("Your next class")}
                </h2>
                <Card className="border-2 border-[#EF863E] dark:border-[#EF863E]">
                  <CardContent className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
                    <ClassDetails view={nextClass} now={now} />
                    <StudentClassActions
                      session={nextClass.item}
                      now={now}
                      onChanged={() => reload(true)}
                    />
                  </CardContent>
                </Card>
              </section>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={group === t.id}
                    onClick={() => setGroup(t.id)}
                    className={toggleClass(group === t.id)}
                  >
                    {tr(t.label)} ({t.count})
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5" role="group" aria-label={tr("How to show the classes")}>
                <button
                  type="button"
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                  className={toggleClass(view === "list")}
                >
                  <List className="h-4 w-4" />
                  {tr("List")}
                </button>
                <button
                  type="button"
                  aria-pressed={view === "calendar"}
                  onClick={() => setView("calendar")}
                  className={toggleClass(view === "calendar")}
                >
                  <CalendarDays className="h-4 w-4" />
                  {tr("Calendar")}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <div className="relative min-w-0 flex-1 basis-60">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label={tr("Search classes")}
                  placeholder={tr("Search classes...")}
                  className="pl-9"
                />
              </div>
              {courses.length > 1 && (
                <Select value={courseFilter} onValueChange={setCourseFilter}>
                  <SelectTrigger className="w-full sm:w-[230px]" aria-label={tr("Course")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{tr("All my courses")}</SelectItem>
                    {courses.map((c) => (
                      <SelectItem key={c.cohortId} value={c.cohortId}>
                        {c.cohortName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {view === "calendar" ? (
              <CalendarView
                items={filtered.map(({ item: s, group: g }) => ({
                  id: s.id,
                  title: g === "cancelled" ? `Cancelled: ${s.title}` : s.title,
                  date: s.date,
                  timeLabel: s.startTime.slice(0, 5),
                }))}
                onSelectItem={(item) => setOpenId(item.id)}
              />
            ) : filtered.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-[#64748B] dark:text-slate-400">
                  {tr("No class matches your search.")}
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {filtered.map((c) => (
                  <Card key={c.item.id}>
                    <CardContent
                      role="article"
                      className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
                    >
                      <ClassDetails view={c} now={now} />
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <StudentClassActions
                          session={c.item}
                          now={now}
                          onChanged={() => reload(true)}
                        />
                        {feedbackFor(c)}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        <Dialog open={Boolean(opened)} onOpenChange={(open) => !open && setOpenId(null)}>
          <DialogContent className="max-w-md" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>{tr("Live class")}</DialogTitle>
            </DialogHeader>
            {opened && (
              <div className="space-y-4">
                <ClassDetails view={opened} now={now} />
                <StudentClassActions
                  session={opened.item}
                  now={now}
                  onChanged={() => reload(true)}
                />
                {feedbackFor(opened)}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
