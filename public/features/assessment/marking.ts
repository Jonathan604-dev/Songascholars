import { countLabel } from "@/features/student/learner-data";

/** One question with its right answer, as staff write it or as a learner sees it after sending. */
export interface MarkedQuestion {
  type: string;
  options: string[];
  correctIndex?: number | null;
  correctIndices?: number[] | null;
  acceptedAnswers?: string[] | null;
  matchingPairs?: Array<{ left: string; right: string }> | null;
}

/** A written answer without accepted answers can only be marked by a person. */
export function needsTeacher(q: MarkedQuestion): boolean {
  return q.type === "short_answer" && (q.acceptedAnswers ?? []).length === 0;
}

export function formatAnswer(type: string, value: unknown, options: string[]): string {
  if (value === null || value === undefined || value === "") return "No answer";
  if (type === "multiple_choice" || type === "true_false") {
    return options[Number(value)] ?? String(value);
  }
  if (type === "multi_select") {
    const chosen = Array.isArray(value) ? value : [];
    return chosen.map((v) => options[Number(v)] ?? String(v)).join(", ") || "No answer";
  }
  if (type === "matching" && typeof value === "object") {
    const pairs = Object.entries(value as Record<string, string>);
    return pairs.map(([left, right]) => `${left}: ${right || "?"}`).join(", ") || "No answer";
  }
  return String(value);
}

/** The right answer in words, or null when there is no single right answer. */
export function rightAnswer(q: MarkedQuestion): string | null {
  switch (q.type) {
    case "multiple_choice":
    case "true_false":
      return q.options[q.correctIndex ?? -1]?.trim() || null;
    case "multi_select":
      return (
        (q.correctIndices ?? [])
          .map((i) => q.options[i]?.trim())
          .filter(Boolean)
          .join(", ") || null
      );
    case "matching":
      return (
        (q.matchingPairs ?? [])
          .filter((p) => p.left.trim() && p.right.trim())
          .map((p) => `${p.left}: ${p.right}`)
          .join(", ") || null
      );
    default:
      return (q.acceptedAnswers ?? []).join(" / ") || null;
  }
}

/** How the marks of a question are given. It says exactly what the automatic marking does. */
export function markingRule(q: MarkedQuestion, marks: number): string {
  const all = countLabel(marks, "mark");
  if (needsTeacher(q)) return `A teacher reads this answer and gives up to ${all}.`;
  switch (q.type) {
    case "multi_select":
      return `${all} for choosing all the right answers and no others.`;
    case "matching":
      return `${all} when every pair is right.`;
    case "fill_blank":
    case "short_answer":
      return (q.acceptedAnswers ?? []).length > 1
        ? `${all} for any one of these answers. Capital letters do not matter.`
        : `${all} for this answer. Capital letters do not matter.`;
    default:
      return `${all} for the right answer.`;
  }
}
