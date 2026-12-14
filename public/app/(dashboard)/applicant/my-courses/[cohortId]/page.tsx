"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  HelpCircle,
  MapPin,
  Megaphone,
  PlayCircle,
  Send,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useStudentWorkspace,
  type StudentAssignmentItem,
  type StudentMaterialItem,
  type StudentQuizItem,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { formatDate } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";

type ClassroomTab =
  | "lessons"
  | "sessions"
  | "assignments"
  | "quizzes"
  | "announcements";

function getEmbedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname.includes("youtube.com") &&
      parsed.searchParams.get("v")
    ) {
      return `https://www.youtube.com/embed/${parsed.searchParams.get("v")}`;
    }
    if (parsed.hostname === "youtu.be") {
      const id = parsed.pathname.replace(/^\//, "");
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (parsed.hostname.includes("vimeo.com")) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}

export default function CourseClassroomPage() {
  const params = useParams();
  const cohortId = String(params?.cohortId ?? "");
  const { data, loading, reload } = useStudentWorkspace();

  const [tab, setTab] = React.useState<ClassroomTab>("lessons");
  const [activeLesson, setActiveLesson] =
    React.useState<StudentMaterialItem | null>(null);
  const [completingId, setCompletingId] = React.useState<string | null>(null);

  // Assignment submission modal
  const [submitTarget, setSubmitTarget] =
    React.useState<StudentAssignmentItem | null>(null);
  const [submissionText, setSubmissionText] = React.useState("");
  const [submittingAssignment, setSubmittingAssignment] = React.useState(false);

  // Quiz runner modal
  const [activeQuiz, setActiveQuiz] = React.useState<StudentQuizItem | null>(
    null
  );
  const [quizAnswers, setQuizAnswers] = React.useState<Record<string, number>>(
    {}
  );
  const [submittingQuiz, setSubmittingQuiz] = React.useState(false);

  // Mentor Q&A composer
  const [mentorRecipientId, setMentorRecipientId] = React.useState("");
  const [msgSubject, setMsgSubject] = React.useState("");
  const [msgBody, setMsgBody] = React.useState("");
  const [sendingMsg, setSendingMsg] = React.useState(false);

  const course = React.useMemo(
    () => (data?.enrolledCourses ?? []).find((c) => c.cohortId === cohortId),
    [data?.enrolledCourses, cohortId]
  );

  const lessons = React.useMemo(
    () => (data?.materials ?? []).filter((m) => m.cohortId === cohortId),
    [data?.materials, cohortId]
  );

  const lessonsByModule = React.useMemo(() => {
    const map = new Map<string, StudentMaterialItem[]>();
    for (const item of lessons) {
      const mod = item.moduleName || "Module 1";
      const list = map.get(mod) ?? [];
      list.push(item);
      map.set(mod, list);
    }
    return Array.from(map.entries());
  }, [lessons]);

  const sessions = React.useMemo(
    () => (data?.sessions ?? []).filter((s) => s.cohortId === cohortId),
    [data?.sessions, cohortId]
  );

  const assignments = React.useMemo(
    () => (data?.assignments ?? []).filter((a) => a.cohortId === cohortId),
    [data?.assignments, cohortId]
  );

  const quizzes = React.useMemo(
    () => (data?.quizzes ?? []).filter((q) => q.cohortId === cohortId),
    [data?.quizzes, cohortId]
  );

  const announcements = React.useMemo(
    () =>
      (data?.announcements ?? []).filter(
        (an) =>
          an.cohortId === cohortId ||
          an.audience === "all_participants" ||
          (course && an.programId === course.programId)
      ),
    [data?.announcements, cohortId, course]
  );

  React.useEffect(() => {
    if (!activeLesson && lessons[0]) {
      setActiveLesson(lessons[0]);
    }
  }, [activeLesson, lessons]);

  React.useEffect(() => {
    if (!mentorRecipientId && course?.mentors[0]?.id) {
      setMentorRecipientId(course.mentors[0].id);
    }
  }, [mentorRecipientId, course?.mentors]);

  const handleMarkComplete = async (material: StudentMaterialItem) => {
    setCompletingId(material.id);
    try {
      const res = await liveLearningApi.completeMaterial(material.id);
      await reload(true);
      toast.success(
        `Lesson completed! Course progress is now ${res.progressPercent}%.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not mark lesson complete."
      );
    } finally {
      setCompletingId(null);
    }
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget || !submissionText.trim()) {
      toast.error("Please enter your assignment response.");
      return;
    }
    setSubmittingAssignment(true);
    try {
      await liveLearningApi.submitAssignment(
        submitTarget.id,
        submissionText.trim()
      );
      await reload(true);
      toast.success(`Assignment "${submitTarget.title}" submitted.`);
      setSubmitTarget(null);
      setSubmissionText("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit assignment."
      );
    } finally {
      setSubmittingAssignment(false);
    }
  };

  const handleAttemptQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;
    setSubmittingQuiz(true);
    try {
      const result = await liveLearningApi.attemptQuiz(
        activeQuiz.id,
        quizAnswers
      );
      await reload(true);
      toast.success(
        `Quiz graded: ${result.score}/${result.maxScore} (${result.percent}%) — ${result.passed ? "Passed" : "Try again"}`
      );
      setActiveQuiz(null);
      setQuizAnswers({});
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit quiz."
      );
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentorRecipientId || !msgSubject.trim() || !msgBody.trim()) {
      toast.error("Please select a mentor and enter subject and message.");
      return;
    }
    setSendingMsg(true);
    try {
      await liveLearningApi.sendDirectMessage({
        recipientId: mentorRecipientId,
        subject: msgSubject.trim(),
        body: msgBody.trim(),
      });
      await reload(true);
      setMsgSubject("");
      setMsgBody("");
      toast.success("Message sent to your mentor.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell
        role="applicant"
        pageTitle={course?.cohortName ?? "Course Classroom"}
      >
        {loading && !data ? (
          <div className="space-y-6">
            <Skeleton className="h-36 w-full rounded-[12px]" />
            <Skeleton className="h-72 w-full rounded-[12px]" />
          </div>
        ) : !course ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <p className="font-serif text-lg font-bold text-[#14265B]">
                Course not found in your enrollments
              </p>
              <div className="mt-4">
                <SecondaryButton size="sm" asChild>
                  <Link href="/applicant/my-courses">
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back to My Courses</span>
                  </Link>
                </SecondaryButton>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div>
              <Link
                href="/applicant/my-courses"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14265B] hover:text-[#C26227]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to My Courses</span>
              </Link>
            </div>

            {/* Course Header Banner */}
            <Card className="border-t-4 border-t-[#EF863E]">
              <CardContent className="space-y-4 pt-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="orange">{course.programName}</Badge>
                      <StatusBadge status={course.enrollmentStatus} />
                    </div>
                    <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                      {course.cohortName}
                    </h2>
                    <p className="text-sm text-[#64748B]">
                      {course.activityName} · {formatDate(course.startDate)} –{" "}
                      {formatDate(course.endDate)}
                    </p>
                    {course.mentors.length > 0 && (
                      <p className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                        <UserCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                        <span>
                          Mentors:{" "}
                          <strong className="text-[#14265B]">
                            {course.mentors.map((m) => m.name).join(", ")}
                          </strong>
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="w-full max-w-xs space-y-1.5 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#14265B]">
                      <span>Course Progress</span>
                      <span>{course.progressPercent}%</span>
                    </div>
                    <Progress value={course.progressPercent} />
                    <p className="text-[11px] text-[#64748B]">
                      {course.completedLessons} of {course.totalLessons} lessons
                      completed
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Classroom Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-2">
              {(
                [
                  { key: "lessons", label: `Lessons (${lessons.length})`, icon: BookOpen },
                  { key: "sessions", label: `Live Sessions (${sessions.length})`, icon: Calendar },
                  { key: "assignments", label: `Assignments (${assignments.length})`, icon: ClipboardList },
                  { key: "quizzes", label: `Quizzes (${quizzes.length})`, icon: HelpCircle },
                  { key: "announcements", label: `Updates & Q&A (${announcements.length})`, icon: Megaphone },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer",
                      active
                        ? "bg-[#14265B] text-white"
                        : "bg-white text-[#1E293B] border border-[#E5E7EB] hover:bg-[#F5F6FA]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Lessons & Materials */}
            {tab === "lessons" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-5">
                  {lessonsByModule.length === 0 ? (
                    <Card>
                      <CardContent className="py-10 text-center text-sm text-[#64748B]">
                        No lessons or learning materials have been published for
                        this cohort yet.
                      </CardContent>
                    </Card>
                  ) : (
                    lessonsByModule.map(([modName, items]) => (
                      <Card key={modName}>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-bold uppercase tracking-wider text-[#14265B]">
                            {modName}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          {items.map((mat) => {
                            const selected = activeLesson?.id === mat.id;
                            return (
                              <button
                                key={mat.id}
                                type="button"
                                onClick={() => setActiveLesson(mat)}
                                className={cn(
                                  "flex w-full items-start justify-between gap-2 rounded-[8px] border p-3 text-left transition-colors cursor-pointer",
                                  selected
                                    ? "border-[#EF863E] bg-[#FFF7ED]"
                                    : "border-[#E5E7EB] bg-white hover:bg-[#F8FAFC]"
                                )}
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  {mat.completed ? (
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                                  ) : mat.type === "video" ? (
                                    <PlayCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C26227]" />
                                  ) : (
                                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#14265B]" />
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[#14265B] truncate">
                                      {mat.title}
                                    </p>
                                    <p className="text-[11px] text-[#64748B]">
                                      {mat.type.toUpperCase()}
                                      {mat.durationMinutes
                                        ? ` · ${mat.durationMinutes} min`
                                        : ""}
                                    </p>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>

                <div className="lg:col-span-7">
                  {activeLesson ? (
                    <Card>
                      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <Badge variant="default">
                            {activeLesson.moduleName} ·{" "}
                            {activeLesson.type.toUpperCase()}
                          </Badge>
                          <CardTitle className="font-serif text-xl text-[#14265B]">
                            {activeLesson.title}
                          </CardTitle>
                        </div>
                        <PrimaryButton
                          type="button"
                          size="sm"
                          disabled={
                            activeLesson.completed ||
                            completingId === activeLesson.id
                          }
                          loading={completingId === activeLesson.id}
                          onClick={() => void handleMarkComplete(activeLesson)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            {activeLesson.completed
                              ? "Completed"
                              : "Mark Complete"}
                          </span>
                        </PrimaryButton>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {activeLesson.url &&
                          (() => {
                            const embed = getEmbedUrl(activeLesson.url);
                            if (embed) {
                              return (
                                <div className="aspect-video w-full overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-black">
                                  <iframe
                                    src={embed}
                                    title={activeLesson.title}
                                    className="h-full w-full"
                                    allowFullScreen
                                  />
                                </div>
                              );
                            }
                            if (
                              activeLesson.type === "video" &&
                              /\.(mp4|webm)(\?|$)/i.test(activeLesson.url)
                            ) {
                              return (
                                <video
                                  src={activeLesson.url}
                                  controls
                                  className="aspect-video w-full rounded-[10px] border border-[#E5E7EB] bg-black"
                                />
                              );
                            }
                            return null;
                          })()}

                        {activeLesson.description && (
                          <p className="whitespace-pre-line text-sm text-[#1E293B]">
                            {activeLesson.description}
                          </p>
                        )}

                        {activeLesson.url && (
                          <div className="pt-2">
                            <SecondaryButton size="sm" asChild>
                              <a
                                href={activeLesson.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <ExternalLink className="h-4 w-4" />
                                <span>Open Resource</span>
                              </a>
                            </SecondaryButton>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ) : (
                    <Card>
                      <CardContent className="py-12 text-center text-sm text-[#64748B]">
                        Select a lesson from the left to begin learning.
                      </CardContent>
                    </Card>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: Live Sessions */}
            {tab === "sessions" && (
              <div className="space-y-3">
                {sessions.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-[#64748B]">
                      No training sessions scheduled for this cohort yet.
                    </CardContent>
                  </Card>
                ) : (
                  sessions.map((s) => (
                    <Card key={s.id}>
                      <CardContent className="flex flex-col justify-between gap-3 pt-5 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={s.status} />
                            {s.trainerName && (
                              <span className="text-xs font-semibold text-[#64748B]">
                                Trainer: {s.trainerName}
                              </span>
                            )}
                          </div>
                          <p className="font-serif text-base font-bold text-[#14265B]">
                            {s.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {formatDate(s.date)} · {s.startTime}–{s.endTime}
                            </span>
                            {s.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {s.location}
                              </span>
                            )}
                          </div>
                        </div>
                        {s.meetingLink && s.status !== "cancelled" && (
                          <PrimaryButton size="sm" asChild>
                            <a
                              href={s.meetingLink}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ExternalLink className="h-4 w-4" />
                              <span>Join Meeting</span>
                            </a>
                          </PrimaryButton>
                        )}
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: Assignments */}
            {tab === "assignments" && (
              <div className="space-y-3">
                {assignments.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-[#64748B]">
                      No assignments posted for this cohort yet.
                    </CardContent>
                  </Card>
                ) : (
                  assignments.map((a) => (
                    <Card key={a.id}>
                      <CardContent className="space-y-3 pt-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge
                                status={
                                  a.submission ? a.submission.status : "pending"
                                }
                              />
                              <span className="text-xs text-[#64748B]">
                                Due {formatDate(a.dueDate)} · Max {a.maxScore}{" "}
                                pts
                              </span>
                            </div>
                            <h3 className="font-serif text-base font-bold text-[#14265B]">
                              {a.title}
                            </h3>
                            <p className="text-sm text-[#475569]">
                              {a.description}
                            </p>
                          </div>
                          {!a.submission && (
                            <PrimaryButton
                              size="sm"
                              onClick={() => {
                                setSubmitTarget(a);
                                setSubmissionText("");
                              }}
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Submit Work</span>
                            </PrimaryButton>
                          )}
                        </div>
                        {a.submission && (
                          <div className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs space-y-1">
                            <p className="font-bold text-[#14265B]">
                              Submitted on {formatDate(a.submission.submittedAt)}
                              {a.submission.score !== null
                                ? ` · Score: ${a.submission.score}/${a.maxScore}`
                                : " · Awaiting grading"}
                            </p>
                            {a.submission.feedback && (
                              <p className="text-[#047857]">
                                Mentor feedback: {a.submission.feedback}
                              </p>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}

            {/* TAB 4: Quizzes */}
            {tab === "quizzes" && (
              <div className="space-y-3">
                {quizzes.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-[#64748B]">
                      No quizzes available for this cohort yet.
                    </CardContent>
                  </Card>
                ) : (
                  quizzes.map((q) => (
                    <Card key={q.id}>
                      <CardContent className="flex flex-col justify-between gap-3 pt-5 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="orange">
                              {q.questionCount} questions
                            </Badge>
                            <span className="text-xs text-[#64748B]">
                              Pass mark: {q.passingScore}%
                            </span>
                            {q.latestAttempt && (
                              <Badge
                                variant={
                                  q.latestAttempt.passed ? "default" : "outline"
                                }
                              >
                                Last Score: {q.latestAttempt.score}/
                                {q.latestAttempt.maxScore} (
                                {q.latestAttempt.passed ? "Passed" : "Retry"})
                              </Badge>
                            )}
                          </div>
                          <h3 className="font-serif text-base font-bold text-[#14265B]">
                            {q.title}
                          </h3>
                          {q.description && (
                            <p className="text-sm text-[#475569]">
                              {q.description}
                            </p>
                          )}
                        </div>
                        <PrimaryButton
                          size="sm"
                          onClick={() => {
                            setActiveQuiz(q);
                            setQuizAnswers({});
                          }}
                        >
                          {q.latestAttempt ? "Retake Quiz" : "Take Quiz"}
                        </PrimaryButton>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}

            {/* TAB 5: Announcements & Mentor Q&A */}
            {tab === "announcements" && (
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg text-[#14265B]">
                      Cohort Announcements
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {announcements.length === 0 ? (
                      <p className="py-6 text-center text-sm text-[#64748B]">
                        No announcements yet.
                      </p>
                    ) : (
                      announcements.map((an) => (
                        <div
                          key={an.id}
                          className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 space-y-1"
                        >
                          <div className="flex items-center justify-between text-xs text-[#64748B]">
                            <span className="font-bold text-[#C26227]">
                              {an.authorName}
                            </span>
                            <span>{formatDate(an.publishedAt)}</span>
                          </div>
                          <p className="font-serif text-sm font-bold text-[#14265B]">
                            {an.title}
                          </p>
                          <p className="whitespace-pre-line text-xs text-[#475569]">
                            {an.body}
                          </p>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg text-[#14265B]">
                      Ask Your Mentor
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {course.mentors.length === 0 ? (
                      <p className="py-6 text-center text-sm text-[#64748B]">
                        No mentors assigned to this cohort yet.
                      </p>
                    ) : (
                      <form onSubmit={handleSendMessage} className="space-y-3">
                        <FormField id="qa-mentor" label="Mentor" required>
                          <Select
                            value={mentorRecipientId}
                            onValueChange={setMentorRecipientId}
                          >
                            <SelectTrigger id="qa-mentor">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {course.mentors.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                  {m.name} ({m.email})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </FormField>
                        <FormField id="qa-subj" label="Subject" required>
                          <Input
                            id="qa-subj"
                            placeholder="Question about Module 1..."
                            value={msgSubject}
                            onChange={(e) => setMsgSubject(e.target.value)}
                          />
                        </FormField>
                        <FormField id="qa-body" label="Message" required>
                          <Textarea
                            id="qa-body"
                            rows={4}
                            value={msgBody}
                            onChange={(e) => setMsgBody(e.target.value)}
                          />
                        </FormField>
                        <PrimaryButton
                          type="submit"
                          size="sm"
                          loading={sendingMsg}
                        >
                          <Send className="h-4 w-4" />
                          <span>Send Message</span>
                        </PrimaryButton>
                      </form>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* Submit Assignment Dialog */}
        <Dialog
          open={Boolean(submitTarget)}
          onOpenChange={(open) => !open && setSubmitTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Submit Assignment</DialogTitle>
              <DialogDescription>{submitTarget?.title}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmitAssignment} className="space-y-4">
              <FormField id="as-resp" label="Your Response / Solution" required>
                <Textarea
                  id="as-resp"
                  rows={6}
                  placeholder="Write your assignment answer or paste links to your completed work..."
                  value={submissionText}
                  onChange={(e) => setSubmissionText(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setSubmitTarget(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  size="sm"
                  loading={submittingAssignment}
                >
                  Submit Assignment
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Take Quiz Dialog */}
        <Dialog
          open={Boolean(activeQuiz)}
          onOpenChange={(open) => !open && setActiveQuiz(null)}
        >
          <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{activeQuiz?.title}</DialogTitle>
              <DialogDescription>
                Select the best answer for each question. Your score is graded
                instantly.
              </DialogDescription>
            </DialogHeader>
            {activeQuiz && (
              <form onSubmit={handleAttemptQuiz} className="space-y-5">
                {activeQuiz.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="space-y-2 rounded-[8px] border border-[#E5E7EB] p-3.5"
                  >
                    <p className="text-sm font-bold text-[#14265B]">
                      {idx + 1}. {q.prompt}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => (
                        <label
                          key={optIdx}
                          className="flex items-center gap-2 rounded-[6px] border border-[#E5E7EB] px-3 py-2 text-sm cursor-pointer hover:bg-[#F8FAFC]"
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            checked={quizAnswers[q.id] === optIdx}
                            onChange={() =>
                              setQuizAnswers((prev) => ({
                                ...prev,
                                [q.id]: optIdx,
                              }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveQuiz(null)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton
                    type="submit"
                    size="sm"
                    loading={submittingQuiz}
                  >
                    Submit Quiz
                  </PrimaryButton>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
