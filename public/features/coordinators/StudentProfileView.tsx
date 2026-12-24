"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
} from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { RiskBadge } from "@/features/coordinators/FallingBehindView";
import { studentProgressApi, type StudentProfile } from "@/lib/api/student-progress-api";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate, formatDateTime } from "@/lib/utils/formatters";

const ACTIVITY = {
  lesson: { icon: BookOpen, label: "Finished lesson" },
  quiz: { icon: ClipboardCheck, label: "Took quiz" },
  assignment: { icon: FileCheck2, label: "Submitted assignment" },
} as const;

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  /** Shown instead of the content when there is nothing to list. */
  empty?: string | false;
  children?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base text-[#14265B] dark:text-slate-100">{title}</CardTitle>
      </CardHeader>
      <CardContent>{empty ? <p className="text-sm text-[#64748B]">{empty}</p> : children}</CardContent>
    </Card>
  );
}

export function StudentProfileView({ studentId }: { studentId: string }) {
  const state = useDemoStore();
  const portalBase = getCoordinatorPortalBaseRoute(getActiveDemoUser(state), state.db.programs);
  const [profile, setProfile] = React.useState<StudentProfile | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const [noteProgramId, setNoteProgramId] = React.useState("");
  const [busy, setBusy] = React.useState<"note" | "reminder" | null>(null);

  const load = React.useCallback(async () => {
    try {
      setProfile(await studentProgressApi.getStudent(studentId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this student.");
    }
  }, [studentId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const run = async (kind: "note" | "reminder", work: () => Promise<unknown>, done: string) => {
    setBusy(kind);
    try {
      await work();
      toast.success(done);
      if (kind === "note") setNote("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const back = (
    <Link
      href={`${portalBase}/participants`}
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14265B] hover:underline dark:text-slate-100"
    >
      <ArrowLeft className="h-4 w-4" />
      All participants
    </Link>
  );

  if (!profile) {
    return (
      <div className="space-y-6">
        {back}
        {error ? (
          <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-[#B91C1C]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </p>
        ) : (
          <div className="space-y-4" aria-busy="true">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        )}
      </div>
    );
  }

  const { student, courses, attendance, weeklyGoal } = profile;
  const programs = Array.from(new Map(courses.map((c) => [c.programId, c.programName])));
  const programId = noteProgramId || programs[0]?.[0] || "";
  const sessions = attendance.attended + attendance.absent;
  const canRemind = courses.some((c) => c.status === "active" && !c.accessEnded);

  return (
    <div className="space-y-6">
      {back}

      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
                {student.name}
              </h2>
              <StatusBadge status={student.status} />
              {student.isMinor && <Badge variant="warning">Minor</Badge>}
            </div>
            <p className="break-words text-sm text-[#475569] dark:text-slate-300">
              {[student.email, student.phone, student.school, student.educationLevel, student.country]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-xs text-[#64748B]">Joined {formatDate(student.joinedAt)}</p>
          </div>
          {canRemind && (
            <SecondaryButton
              type="button"
              size="sm"
              disabled={busy !== null}
              onClick={() =>
                void run(
                  "reminder",
                  () => studentProgressApi.sendReminder(student.id),
                  `Reminder sent to ${student.name}.`
                )
              }
            >
              <Bell className="h-4 w-4" />
              <span>Send reminder</span>
            </SecondaryButton>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: "Lessons finished",
            value: `${courses.reduce((n, c) => n + c.lessonsDone, 0)} of ${courses.reduce((n, c) => n + c.lessons, 0)}`,
          },
          {
            label: "This week",
            value: weeklyGoal.lessonsPerWeek
              ? `${weeklyGoal.completedThisWeek} of ${weeklyGoal.lessonsPerWeek}`
              : String(weeklyGoal.completedThisWeek),
          },
          {
            label: "Sessions attended",
            value: sessions ? `${attendance.attended} of ${sessions}` : "None yet",
          },
          { label: "Certificates", value: String(profile.certificates.length) },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xs font-semibold text-[#64748B]">{stat.label}</p>
              <p className="mt-1 font-serif text-2xl font-bold text-[#14265B] dark:text-slate-100">
                {stat.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <Section title="Courses">
            <ul className="divide-y divide-[#E5E7EB] dark:divide-slate-700">
              {courses.map((c) => (
                <li key={c.enrollmentId} className="space-y-2 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-[#14265B] dark:text-slate-100">
                      {c.courseTitle}
                    </p>
                    <StatusBadge status={c.accessEnded ? "Access ended" : c.status} />
                    {c.riskLevel && <RiskBadge level={c.riskLevel} />}
                  </div>
                  <Progress
                    value={c.progressPercent}
                    aria-label={`${c.courseTitle}: ${c.progressPercent}% complete`}
                  />
                  <p className="text-xs text-[#64748B]">
                    {c.progressPercent}% complete, {c.lessonsDone} of {c.lessons} lessons. Last
                    activity: {c.lastActivityAt ? formatDate(c.lastActivityAt) : "none yet"}
                  </p>
                  {c.reasons.length > 0 && (
                    <p className="text-sm text-[#C26227] dark:text-orange-300">
                      {c.reasons.join(". ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Quizzes" empty={profile.quizzes.length === 0 && "No quizzes taken yet."}>
            <ul className="divide-y divide-[#E5E7EB] dark:divide-slate-700">
              {profile.quizzes.map((q) => (
                <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#14265B] dark:text-slate-100">{q.title}</p>
                    <p className="text-xs text-[#64748B]">
                      {q.courseTitle}, {q.attempts} {q.attempts === 1 ? "attempt" : "attempts"}
                    </p>
                  </div>
                  <span className="flex items-center gap-2 font-bold tabular-nums">
                    {q.bestPercent}%
                    <Badge variant={q.passed ? "success" : "warning"}>
                      {q.passed ? "Passed" : `Needs ${q.passingScore}%`}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section
            title="Assignments"
            empty={profile.assignments.length === 0 && "These courses have no assignments."}
          >
            <ul className="divide-y divide-[#E5E7EB] dark:divide-slate-700">
              {profile.assignments.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#14265B] dark:text-slate-100">{a.title}</p>
                    <p className="text-xs text-[#64748B]">
                      {a.submittedAt
                        ? `Submitted ${formatDate(a.submittedAt)}`
                        : `Due ${formatDate(a.dueDate)}`}
                    </p>
                  </div>
                  <span className="flex items-center gap-2 font-bold tabular-nums">
                    {a.score !== null && `${a.score} of ${a.maxScore}`}
                    <StatusBadge status={a.status} />
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <div className="space-y-6">
          {profile.notes && (
            <Section title="Follow-up notes">
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    "note",
                    () => studentProgressApi.addNote(student.id, programId, note.trim()),
                    "Note saved."
                  );
                }}
              >
                <label
                  htmlFor="follow-up-note"
                  className="text-xs text-[#64748B]"
                >
                  Only staff of this program can read these notes. The student cannot.
                </label>
                <Textarea
                  id="follow-up-note"
                  value={note}
                  maxLength={1000}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="For example: Called today, internet problem, will continue Monday."
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {programs.length > 1 ? (
                    <select
                      aria-label="Program for this note"
                      value={programId}
                      onChange={(e) => setNoteProgramId(e.target.value)}
                      className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {programs.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span />
                  )}
                  <PrimaryButton
                    type="submit"
                    size="sm"
                    loading={busy === "note"}
                    disabled={busy !== null || note.trim().length < 3}
                  >
                    Save note
                  </PrimaryButton>
                </div>
              </form>
              <ul className="mt-4 space-y-3">
                {profile.notes.map((n) => (
                  <li key={n.id} className="border-t border-[#E5E7EB] pt-3 text-sm dark:border-slate-700">
                    <p className="whitespace-pre-wrap break-words text-[#1E293B] dark:text-slate-200">
                      {n.note}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {n.authorName || "Former staff member"}, {formatDateTime(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section
            title="Recent activity"
            empty={profile.activity.length === 0 && "No activity yet."}
          >
            <ul className="space-y-3">
              {profile.activity.map((a, i) => {
                const { icon: Icon, label } = ACTIVITY[a.kind];
                return (
                  <li key={i} className="flex items-start gap-2.5 text-sm">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                    <div className="min-w-0">
                      <p className="text-[#1E293B] dark:text-slate-200">
                        {label}: {a.title}
                      </p>
                      <p className="text-xs text-[#64748B]">{formatDateTime(a.happenedAt)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>

          {profile.certificates.length > 0 && (
            <Section title="Certificates">
              <ul className="space-y-3">
                {profile.certificates.map((c) => (
                  <li key={c.id} className="flex items-center gap-2.5 text-sm">
                    <Award className="h-4 w-4 shrink-0 text-[#EF863E]" />
                    <span className="min-w-0 flex-1">{c.title}</span>
                    <StatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
