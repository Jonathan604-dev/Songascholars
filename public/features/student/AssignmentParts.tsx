"use client";

import * as React from "react";
import { Download, ExternalLink, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  acceptsFile,
  acceptsText,
  prepareSubmissionFile,
  submissionFileRules,
} from "@/features/student/assignment-status";
import { countLabel } from "@/features/student/learner-data";
import { useDraft } from "@/features/student/useDraft";
import type { StudentAssignmentItem } from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { getPrivateDocumentDownloadUrl, uploadFileToNeonS3 } from "@/lib/api/media-upload";
import { formatBytes, formatDateTime } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

const chipClass =
  "inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 pointer-coarse:min-h-9 text-xs font-medium text-[#14265B] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

/** A file button. Private files get a fresh short-lived link each time they are opened. */
export function FileChip({
  fileName,
  url,
  documentId,
}: {
  fileName: string;
  url?: string | null;
  documentId?: string | null;
}) {
  const { t } = useLanguage();
  const label = (
    <>
      <Download className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" />
      <span className="truncate">{fileName}</span>
    </>
  );
  if (url) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={chipClass}>
        {label}
      </a>
    );
  }
  if (!documentId) return null;
  return (
    <button
      type="button"
      className={chipClass}
      onClick={async () => {
        try {
          const file = await getPrivateDocumentDownloadUrl(documentId);
          window.open(file.downloadUrl, "_blank", "noopener,noreferrer");
        } catch (err) {
          toast.error(err instanceof Error ? err.message : t("Could not open the file."));
        }
      }}
    >
      {label}
    </button>
  );
}

/** "100 marks · 60 to pass" */
export function marksLabel(a: StudentAssignmentItem): string {
  const pass = a.passingScore ?? 0;
  return `${countLabel(a.maxScore, "mark")}${pass > 0 && pass <= a.maxScore ? ` · ${pass} to pass` : ""}`;
}

/** The marking guide. It opens by itself once the work is sent, and shows the marks when given. */
export function AssignmentGuide({
  assignment: a,
  justSent = false,
}: {
  assignment: StudentAssignmentItem;
  /** New work has no marks yet, even when older work had. */
  justSent?: boolean;
}) {
  const { t } = useLanguage();
  const guide = a.rubric ?? [];
  if (guide.length === 0) return null;
  const given = !justSent && a.submission?.score != null ? (a.submission.rubricScores ?? {}) : {};
  return (
    <details
      open={justSent || Boolean(a.submission)}
      className="rounded-[8px] border border-[#E5E7EB] bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-950"
    >
      <summary className="cursor-pointer font-semibold text-[#14265B] dark:text-slate-100">
        {Object.keys(given).length > 0
          ? t("Marking guide: where your marks come from")
          : t("Marking guide: how your work is marked")}
      </summary>
      <ul className="mt-2 space-y-2">
        {guide.map((part) => (
          <li key={part.criterion} className="text-[#475569] dark:text-slate-300">
            <div className="flex justify-between gap-3">
              <span className="min-w-0 break-words font-medium">{part.criterion}</span>
              <span className="shrink-0 font-semibold text-[#14265B] dark:text-slate-100">
                {given[part.criterion] !== undefined
                  ? `${given[part.criterion]}/${part.maxMarks}`
                  : t(countLabel(part.maxMarks, "mark"))}
              </span>
            </div>
            {part.description && <p className="break-words">{part.description}</p>}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Everything the teacher added to help: files, a link, and how the marks are given. */
export function AssignmentHelp({ assignment: a }: { assignment: StudentAssignmentItem }) {
  const { t } = useLanguage();
  const files = a.starterFiles ?? [];
  const guide = a.rubric ?? [];
  const link = a.resourceUrl && /^https?:\/\//i.test(a.resourceUrl) ? a.resourceUrl : null;
  if (files.length === 0 && guide.length === 0 && !link) return null;
  return (
    <div className="space-y-2">
      {(files.length > 0 || link) && (
        <div className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <FileChip key={i} fileName={f.fileName} url={f.url} documentId={f.documentId} />
          ))}
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className={chipClass}>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" />
              <span>{t("Helpful link")}</span>
            </a>
          )}
        </div>
      )}
      <AssignmentGuide key={a.submission ? "sent" : "new"} assignment={a} />
    </div>
  );
}

/** What the learner sent and what the teacher answered. */
export function SubmissionSummary({ assignment: a }: { assignment: StudentAssignmentItem }) {
  const { t } = useLanguage();
  const sent = a.submission;
  if (!sent) return null;
  return (
    <div className="space-y-2 rounded-[8px] border border-[#E5E7EB] bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-950">
      <p className="font-bold text-[#14265B] dark:text-slate-100">
        {t("Sent")}{" "}{formatDateTime(sent.submittedAt)} ·{" "}
        {sent.score !== null ? t("Score: {0}/{1}", sent.score, a.maxScore) : t("Waiting for a grade")}
      </p>
      {sent.files && sent.files.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {sent.files.map((f) => (
            <FileChip key={f.id} fileName={f.fileName} documentId={f.id} />
          ))}
        </div>
      )}
      {sent.feedback && (
        <p className="whitespace-pre-line text-[#047857] dark:text-emerald-400">
          {t("Teacher:")}{" "}{sent.feedback}
        </p>
      )}
      {sent.feedbackFile && (
        <FileChip fileName={sent.feedbackFile.fileName} documentId={sent.feedbackFile.id} />
      )}
    </div>
  );
}

export function SubmitAssignmentDialog({
  assignment,
  onClose,
  onSubmitted,
}: {
  assignment: StudentAssignmentItem | null;
  onClose: () => void;
  onSubmitted: () => Promise<unknown>;
}) {
  return (
    <Dialog open={Boolean(assignment)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        {assignment && (
          <SubmitForm
            key={assignment.id}
            assignment={assignment}
            onClose={onClose}
            onSubmitted={onSubmitted}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SubmitForm({
  assignment: a,
  onClose,
  onSubmitted,
}: {
  assignment: StudentAssignmentItem;
  onClose: () => void;
  onSubmitted: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const draft = useDraft<string>(`assignment:${a.id}`);
  const [text, setText] = React.useState(() => draft.read() ?? a.submission?.textResponse ?? "");
  const [file, setFile] = React.useState<File | null>(null);
  const [sending, setSending] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  // Kept so that a failed send does not upload the same file twice.
  const uploaded = React.useRef<{ file: File; id: string } | null>(null);
  const withText = acceptsText(a);
  const withFile = acceptsFile(a);
  const rules = submissionFileRules(a);
  const triesLeft = (a.maxAttempts ?? 0) - (a.attemptsUsed ?? 0);

  const chooseFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = "";
    if (!chosen) return;
    const ready = prepareSubmissionFile(a, chosen);
    if (typeof ready === "string") toast.error(ready);
    else setFile(ready);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const answer = withText ? text.trim() : "";
    if (!answer && !file) {
      toast.error(
        !withFile
          ? t("Write your answer first.")
          : withText
            ? t("Write your answer or add a file first.")
            : t("Add your file first.")
      );
      return;
    }
    setSending(true);
    try {
      if (file && uploaded.current?.file !== file) {
        const saved = await uploadFileToNeonS3({
          file,
          purpose: "document",
          category: "Assignment",
        });
        uploaded.current = { file, id: saved.recordId };
      }
      await liveLearningApi.submitAssignment(a.id, {
        ...(answer ? { textResponse: answer } : {}),
        ...(file && uploaded.current ? { documentId: uploaded.current.id } : {}),
      });
      draft.write(null);
      await onSubmitted();
      setSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not send your work."));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <>
        <DialogHeader>
          <DialogTitle className="text-[#14265B] dark:text-slate-100">{t("Your work was sent")}</DialogTitle>
          <DialogDescription>
            {t("Your teacher will read \"")}{a.title}{t("\" and give your marks. We will tell you when they are ready.")}
          </DialogDescription>
        </DialogHeader>
        <AssignmentGuide assignment={a} justSent />
        <div className="flex justify-end">
          <PrimaryButton type="button" size="sm" onClick={onClose}>
            {t("Done")}
          </PrimaryButton>
        </div>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-[#14265B] dark:text-slate-100">{a.title}</DialogTitle>
        <DialogDescription className="whitespace-pre-line">{a.description}</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 text-sm">
        {a.instructions && (
          <p className="whitespace-pre-line text-slate-700 dark:text-slate-200">{a.instructions}</p>
        )}
        <AssignmentHelp assignment={a} />
        <p className="text-xs text-[#64748B] dark:text-slate-400">
          {t("Send by")}{" "}{formatDateTime(a.dueDate)} · {t(marksLabel(a))}
          {triesLeft > 0 && t(" · You can send it {0} more {1}", triesLeft, triesLeft === 1 ? "time" : "times")}
        </p>
      </div>
      <form onSubmit={send} className="space-y-4">
        {withText && (
          <FormField
            id="as-body"
            label={a.submissionFormat === "url_or_file" ? t("Your link or answer") : t("Your answer")}
          >
            <Textarea
              id="as-body"
              rows={6}
              maxLength={10000}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                draft.write(e.target.value);
              }}
              placeholder={t("Write here...")}
            />
          </FormField>
        )}
        {withFile && (
          <div className="space-y-2">
            <input
              ref={inputRef}
              type="file"
              accept={rules.extensions.map((ext) => `.${ext}${ext === "jpg" ? ",.jpeg" : ""}`).join(",")}
              onChange={chooseFile}
              className="sr-only"
              aria-label={t("Choose a file")}
            />
            {file ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm dark:border-slate-700">
                <span className="min-w-0 truncate font-medium text-[#14265B] dark:text-slate-100">
                  {file.name} ({formatBytes(file.size)})
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={sending}
                  aria-label={t("Remove the file")}
                  onClick={() => setFile(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <SecondaryButton type="button" size="sm" onClick={() => inputRef.current?.click()}>
                <Paperclip className="h-4 w-4" />
                <span>{t("Add a file")}</span>
              </SecondaryButton>
            )}
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              {rules.extensions.join(", ")}{" "}{t("· up to")}{" "}{rules.maxMb}{" "}{t("MB")}
            </p>
            {Boolean(a.submission?.files?.length) && (
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {t("Your teacher still sees the files you sent before.")}
              </p>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <SecondaryButton type="button" size="sm" disabled={sending} onClick={onClose}>
            {t("Cancel")}
          </SecondaryButton>
          <PrimaryButton type="submit" size="sm" loading={sending}>
            {t("Send my work")}
          </PrimaryButton>
        </div>
      </form>
    </>
  );
}
