"use client";

import * as React from "react";
import {
  BookOpen,
  ClipboardCheck,
  Clock,
  Code2,
  ExternalLink,
  FileCheck2,
  FileText,
  Lock,
  Paperclip,
  Video,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils/formatters";
import { resolveMediaPlayer } from "@/lib/utils/media-player";
import { cn } from "@/lib/utils/cn";

export interface PreviewLesson {
  id: string;
  title: string;
  type: string;
  order: number;
  durationMinutes?: number | null;
  isLocked: boolean;
  resourceCount: number;
  url?: string;
  description?: string;
  contentMarkdown?: string;
  videoThumbnailUrl?: string;
  videoTranscript?: string;
  videoCaptionsUrl?: string;
  practicalInstructions?: string;
  resources?: Array<{ id: string; fileName: string; url: string; allowDownload: boolean }>;
}

export interface PreviewQuiz {
  id: string;
  title: string;
  description?: string;
  timeLimitMinutes?: number | null;
  maxAttempts?: number;
  questionCount: number;
  totalMarks: number;
  passingScore: number;
  questions?: Array<{
    id?: string;
    type?: string;
    prompt?: string;
    imageUrl?: string | null;
    options?: string[];
    matchingPairs?: Array<{ left: string; right: string }>;
  }>;
}

export interface PreviewAssignment {
  id: string;
  title: string;
  description?: string;
  assignmentType: string;
  dueDate: string;
  maxScore: number;
}

export interface PreviewSection {
  id: string;
  title: string;
  lessons: PreviewLesson[];
  quizzes: PreviewQuiz[];
  assignments: PreviewAssignment[];
}

type PreviewItem =
  | { kind: "lesson"; key: string; item: PreviewLesson }
  | { kind: "quiz"; key: string; item: PreviewQuiz }
  | { kind: "assignment"; key: string; item: PreviewAssignment };

function sectionItems(section: PreviewSection): PreviewItem[] {
  return [
    ...section.lessons.map((item) => ({ kind: "lesson" as const, key: `l-${item.id}`, item })),
    ...section.quizzes.map((item) => ({ kind: "quiz" as const, key: `q-${item.id}`, item })),
    ...section.assignments.map((item) => ({
      kind: "assignment" as const,
      key: `a-${item.id}`,
      item,
    })),
  ];
}

function TextBlock({
  icon: Icon,
  title,
  text,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  text: string;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <p className="flex items-center gap-1.5 text-xs font-bold text-[#14265B] dark:text-slate-100">
        <Icon className="h-4 w-4 text-[#EF863E]" />
        {title}
      </p>
      <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">
        {text}
      </div>
    </div>
  );
}

function LessonView({ lesson }: { lesson: PreviewLesson }) {
  const player = resolveMediaPlayer(lesson.url ?? null);
  const resources = lesson.resources ?? [];
  const isEmpty =
    player.kind === "none" &&
    !lesson.contentMarkdown &&
    !lesson.practicalInstructions &&
    resources.length === 0;
  return (
    <div className="space-y-4">
      {lesson.description && (
        <p className="text-sm text-slate-600 dark:text-slate-300">{lesson.description}</p>
      )}
      {player.kind === "iframe" && (
        <div className="aspect-video overflow-hidden rounded-xl bg-black">
          <iframe
            src={player.src}
            title={lesson.title}
            className="h-full w-full"
            allow="encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
      {player.kind === "video" && (
        <div className="aspect-video overflow-hidden rounded-xl bg-black">
          <video
            key={player.src}
            src={player.src}
            poster={lesson.videoThumbnailUrl || undefined}
            controls
            className="h-full w-full"
          >
            {lesson.videoCaptionsUrl && (
              <track kind="captions" src={lesson.videoCaptionsUrl} srcLang="en" label="English" />
            )}
          </video>
        </div>
      )}
      {player.kind === "link" && (
        <a
          href={player.src}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-2 text-sm font-semibold text-[#14265B] underline dark:text-slate-100"
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          <span className="truncate">Open lesson file</span>
        </a>
      )}
      {lesson.videoThumbnailUrl && player.kind !== "video" && (
        <img
          src={lesson.videoThumbnailUrl}
          alt={lesson.title}
          className="max-h-80 w-full rounded-xl object-contain"
        />
      )}
      {lesson.contentMarkdown && (
        <TextBlock icon={BookOpen} title="Lesson notes" text={lesson.contentMarkdown} />
      )}
      {lesson.practicalInstructions && (
        <TextBlock icon={Code2} title="Practical exercise" text={lesson.practicalInstructions} />
      )}
      {lesson.videoTranscript && (
        <TextBlock icon={Video} title="Video transcript" text={lesson.videoTranscript} />
      )}
      {resources.length > 0 && (
        <ul className="space-y-1.5">
          {resources.map((r) => (
            <li key={r.id} className="flex items-center gap-2 text-sm">
              <Paperclip className="h-4 w-4 shrink-0 text-[#EF863E]" />
              {r.allowDownload && /^https?:\/\//i.test(r.url) ? (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate text-[#14265B] underline dark:text-slate-100"
                >
                  {r.fileName}
                </a>
              ) : (
                <span className="truncate text-slate-600 dark:text-slate-300">
                  {r.fileName}
                  {!r.allowDownload && " (download off)"}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {isEmpty && (
        <p className="rounded-xl border border-dashed border-amber-500 p-6 text-center text-sm text-amber-800 dark:text-amber-300">
          This lesson has no video, notes or files yet. Students would see an empty page.
        </p>
      )}
    </div>
  );
}

function QuizView({ quiz }: { quiz: PreviewQuiz }) {
  return (
    <div className="space-y-4">
      {quiz.description && (
        <p className="text-sm text-slate-600 dark:text-slate-300">{quiz.description}</p>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {quiz.questionCount} questions, {quiz.totalMarks} marks, pass mark {quiz.passingScore}%
        {quiz.timeLimitMinutes ? `, ${quiz.timeLimitMinutes} minutes` : ""}
        {quiz.maxAttempts ? `, up to ${quiz.maxAttempts} attempts` : ""}
      </p>
      <ol className="space-y-3">
        {(quiz.questions ?? []).map((q, i) => (
          <li
            key={q.id ?? i}
            className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
          >
            <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
              {i + 1}. {q.prompt}
            </p>
            {q.imageUrl && (
              <img src={q.imageUrl} alt="" className="max-h-56 rounded-lg object-contain" />
            )}
            {(q.options ?? []).length > 0 && (
              <ul className="space-y-1.5">
                {(q.options ?? []).map((option, oi) => (
                  <li
                    key={oi}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    {option}
                  </li>
                ))}
              </ul>
            )}
            {q.type === "matching" && (
              <div className="grid grid-cols-2 gap-3 text-sm text-slate-700 dark:text-slate-200">
                <ul className="space-y-1.5">
                  {(q.matchingPairs ?? []).map((p, pi) => (
                    <li key={pi}>{p.left}</li>
                  ))}
                </ul>
                <ul className="space-y-1.5">
                  {(q.matchingPairs ?? [])
                    .map((p) => p.right)
                    .sort()
                    .map((right, ri) => (
                      <li key={ri}>{right}</li>
                    ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Correct answers are hidden here, as they are for students.
      </p>
    </div>
  );
}

/** Reads the course the way an enrolled student does, without saving any progress. */
export function CourseStudentPreview({ sections }: { sections: PreviewSection[] }) {
  const items = sections.flatMap(sectionItems);
  const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
  const active = items.find((i) => i.key === selectedKey) ?? items[0] ?? null;

  if (!active) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        This course has no lessons, quizzes or assignments yet.
      </p>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
      <nav
        aria-label="Course content"
        className="max-h-[60dvh] space-y-3 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-700"
      >
        {sections.map((section) => (
          <div key={section.id} className="space-y-1">
            <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">{section.title}</p>
            {sectionItems(section).map((entry) => {
              const Icon =
                entry.kind === "quiz"
                  ? ClipboardCheck
                  : entry.kind === "assignment"
                    ? FileCheck2
                    : entry.item.type === "video"
                      ? Video
                      : FileText;
              const isActive = entry.key === active.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => setSelectedKey(entry.key)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs",
                    isActive
                      ? "bg-[#14265B] text-white"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{entry.item.title}</span>
                  {entry.kind === "lesson" && entry.item.isLocked && (
                    <Lock className="h-3 w-3 shrink-0" aria-label="Locked" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 p-5 dark:border-slate-700">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="orange" className="capitalize">
              {active.kind === "lesson" ? active.item.type : active.kind}
            </Badge>
            {active.kind === "lesson" && active.item.durationMinutes ? (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {active.item.durationMinutes} minutes
              </span>
            ) : null}
          </div>
          <h3 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
            {active.item.title}
          </h3>
        </div>
        {active.kind === "lesson" && <LessonView lesson={active.item} />}
        {active.kind === "quiz" && <QuizView quiz={active.item} />}
        {active.kind === "assignment" && (
          <div className="space-y-3">
            <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
              {active.item.description}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Due {formatDate(active.item.dueDate)}, {active.item.maxScore} marks
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
