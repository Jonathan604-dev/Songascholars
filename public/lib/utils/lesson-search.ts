export interface SearchableLesson {
  id: string;
  cohortId: string;
  title: string;
  moduleName: string;
  description: string;
  contentMarkdown?: string;
  videoTranscript?: string;
  practicalInstructions?: string;
  isLocked?: boolean;
}

export interface LessonHit<T> {
  lesson: T;
  /** The words around the match, or empty when only the title matched. */
  excerpt: string;
}

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const readable = (markdown: string) =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#*_`>|~]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Finds lessons that contain every word. Lessons with a match in the title come first. */
export function searchLessons<T extends SearchableLesson>(
  lessons: T[],
  query: string,
  limit = 20
): LessonHit<T>[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.join("").length < 2) return [];
  const hits: Array<LessonHit<T> & { inTitle: boolean }> = [];
  for (const lesson of lessons) {
    const title = plain(`${lesson.title} ${lesson.moduleName}`);
    const body = readable(
      [
        lesson.description,
        lesson.contentMarkdown,
        lesson.practicalInstructions,
        lesson.videoTranscript,
      ]
        .filter(Boolean)
        .join(" ")
    );
    const plainBody = plain(body);
    if (!words.every((w) => title.includes(w) || plainBody.includes(w))) continue;
    const at = Math.min(
      ...words.map((w) => plainBody.indexOf(w)).filter((i) => i >= 0),
      Number.POSITIVE_INFINITY
    );
    const from = Math.max(0, at - 50);
    hits.push({
      lesson,
      inTitle: words.every((w) => title.includes(w)),
      excerpt: Number.isFinite(at)
        ? `${from > 0 ? "…" : ""}${body.slice(from, from + 140).trim()}${body.length > from + 140 ? "…" : ""}`
        : "",
    });
  }
  return hits
    .sort((a, b) => Number(b.inTitle) - Number(a.inTitle))
    .slice(0, limit)
    .map(({ lesson, excerpt }) => ({ lesson, excerpt }));
}
