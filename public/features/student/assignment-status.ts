import type { StudentAssignmentItem } from "@/features/student/useStudentWorkspace";

/** Files the server accepts for learners' work, with the type to use when the browser gives none. */
const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
  txt: "text/plain",
  csv: "text/csv",
  json: "application/json",
};

/** The server's own limit for one document. */
const MAX_DOCUMENT_MB = 25;

function plainExtension(value: string): string {
  const ext = value.trim().replace(/^\./, "").toLowerCase();
  return ext === "jpeg" ? "jpg" : ext;
}

export function submissionFileRules(a: StudentAssignmentItem) {
  const wanted = (a.allowedFileTypes ?? []).map(plainExtension).filter((ext) => ext in FILE_TYPES);
  return {
    extensions: wanted.length > 0 ? wanted : Object.keys(FILE_TYPES),
    maxMb: Math.min(a.maxFileSizeMb ?? 15, MAX_DOCUMENT_MB),
  };
}

/** Returns the file ready to send, or a message that says why it cannot be used. */
export function prepareSubmissionFile(a: StudentAssignmentItem, file: File): File | string {
  const rules = submissionFileRules(a);
  const ext = plainExtension(file.name.split(".").pop() ?? "");
  if (!rules.extensions.includes(ext)) {
    return `Please choose one of these file types: ${rules.extensions.join(", ")}.`;
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > rules.maxMb * 1024 * 1024) {
    return `The file is too big. The limit is ${rules.maxMb} MB.`;
  }
  return file.type === FILE_TYPES[ext]
    ? file
    : new File([file], file.name, { type: FILE_TYPES[ext] });
}

export function acceptsText(a: StudentAssignmentItem): boolean {
  return a.submissionFormat !== "file_only";
}

export function acceptsFile(a: StudentAssignmentItem): boolean {
  return a.submissionFormat !== "text_only";
}

/** What the learner still has to do, or where their work is. */
export function assignmentStage(
  a: StudentAssignmentItem
): "todo" | "waiting" | "graded" | "closed" {
  const status = a.submission?.status;
  if (status === "graded") return "graded";
  const open = a.canSubmit !== false;
  if (!status) return open ? "todo" : "closed";
  if (status === "returned_for_revision") return open ? "todo" : "graded";
  return "waiting";
}

/** The last day has passed and nothing was sent. The course may still accept it. */
export function isOverdue(a: StudentAssignmentItem, now = new Date()): boolean {
  return !a.submission && Boolean(a.dueDate) && new Date(a.dueDate) < now;
}

/** Text of the button that sends work, or null when nothing can be sent. */
export function submitLabel(a: StudentAssignmentItem): string | null {
  if (a.canSubmit === false || a.submission?.status === "graded") return null;
  if (!a.submission) return "Send my work";
  return a.submission.status === "returned_for_revision" ? "Send again" : "Change my work";
}
