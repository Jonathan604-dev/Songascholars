"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { StudentWorkspaceData } from "@/features/student/useStudentWorkspace";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { searchLessons } from "@/lib/utils/lesson-search";

type Hits = ReturnType<typeof searchLessons<StudentWorkspaceData["materials"][number]>>;

function LessonHits({ data, hits }: { data: StudentWorkspaceData; hits: Hits }) {
  const { t } = useLanguage();
  const courseName = (cohortId: string) =>
    data.enrolledCourses.find((c) => c.cohortId === cohortId)?.cohortName ?? "";
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {hits.map(({ lesson, excerpt }) => {
        const words = (
          <>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[#14265B] dark:text-slate-100">
              {lesson.isLocked && <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              {lesson.title}
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              {courseName(lesson.cohortId)}
              {lesson.isLocked && t(" · Finish the lessons before this one first")}
            </p>
            {excerpt && (
              <p className="mt-1 break-words text-sm text-[#475569] dark:text-slate-300">
                {excerpt}
              </p>
            )}
          </>
        );
        return (
          <li key={lesson.id}>
            {lesson.isLocked ? (
              <div className="py-2.5">{words}</div>
            ) : (
              <Link
                href={`/applicant/my-courses/${lesson.cohortId}?lesson=${lesson.id}`}
                className="block rounded-lg py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {words}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Lessons of the student's own courses that match the search at the top of every page. */
export function MatchingLessons({ data, hits }: { data: StudentWorkspaceData; hits: Hits }) {
  const { t } = useLanguage();
  if (hits.length === 0) return null;
  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
          {t("In your lessons")}
        </h2>
        <LessonHits data={data} hits={hits} />
      </CardContent>
    </Card>
  );
}

/** Looks for words inside every lesson of the student's own courses. */
export function LessonSearch({ data }: { data: StudentWorkspaceData }) {
  const { t } = useLanguage();
  const [query, setQuery] = React.useState("");
  const text = React.useDeferredValue(query);
  const hits = React.useMemo(() => searchLessons(data.materials, text), [data.materials, text]);

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <label htmlFor="lesson-search" className="text-sm font-bold text-[#14265B] dark:text-slate-100">
          {t("Search in my lessons")}
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <Input
            id="lesson-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("A word or topic from a lesson")}
            className="pl-9"
          />
        </div>
        {text.trim().length >= 2 && (
          <div aria-live="polite">
            {hits.length === 0 ? (
              <p className="text-sm text-[#64748B] dark:text-slate-400">
                {t("No lesson has these words. Try another word.")}
              </p>
            ) : (
              <LessonHits data={data} hits={hits} />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
