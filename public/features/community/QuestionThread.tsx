"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/features/student/useDraft";
import { communityApi, type CommunityPost, type LessonQuestion } from "@/lib/api/community-api";
import { formatDateTime } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

type Kind = "questions" | "answers";

function Post({
  post,
  canRemove,
  onRemove,
}: {
  post: CommunityPost;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
        <span className="font-semibold text-[#14265B] dark:text-slate-100">
          {post.mine ? t("You") : post.name}
        </span>
        {post.fromTeam && <Badge variant="orange">{t("Songa team")}</Badge>}
        <span>{formatDateTime(post.createdAt)}</span>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("Remove")}
            className="rounded p-1 text-[#64748B] hover:text-[#B91C1C]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <p className="whitespace-pre-line break-words text-sm text-[#334155] dark:text-slate-200">
        {post.body}
      </p>
    </div>
  );
}

/** One text box with a button. Keeps what was typed when sending fails or the page closes. */
export function PostForm({
  draftKey,
  label,
  button,
  onSend,
}: {
  draftKey: string;
  label: string;
  button: string;
  onSend: (text: string) => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const draft = useDraft<string>(draftKey);
  const [text, setText] = React.useState(() => draft.read() ?? "");
  const [busy, setBusy] = React.useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 2) return;
    setBusy(true);
    try {
      await onSend(text.trim());
      setText("");
      draft.write(null);
      toast.success(t("Sent."));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t("Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} className="space-y-2">
      <Textarea
        aria-label={t(label)}
        placeholder={t(label)}
        rows={2}
        maxLength={2000}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          draft.write(e.target.value || null);
        }}
      />
      <div className="flex justify-end">
        <PrimaryButton type="submit" size="sm" loading={busy} disabled={text.trim().length < 2}>
          {t(button)}
        </PrimaryButton>
      </div>
    </form>
  );
}

/** A question, its answers and the answer box. Staff may remove anything, learners their own words. */
export function QuestionThread({
  question,
  staff = false,
  onChanged,
}: {
  question: LessonQuestion;
  staff?: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [answering, setAnswering] = React.useState(false);
  const [removing, setRemoving] = React.useState<{ kind: Kind; id: string } | null>(null);

  return (
    <div className="space-y-3">
      <Post
        post={question}
        canRemove={staff || question.mine}
        onRemove={() => setRemoving({ kind: "questions", id: question.id })}
      />
      {question.answers.length > 0 && (
        <div className="space-y-3 border-l-2 border-[#EF863E] pl-3">
          {question.answers.map((a) => (
            <Post
              key={a.id}
              post={a}
              canRemove={staff || a.mine}
              onRemove={() => setRemoving({ kind: "answers", id: a.id })}
            />
          ))}
        </div>
      )}
      {answering ? (
        <PostForm
          draftKey={`answer:${question.id}`}
          label={t("Write your answer")}
          button={t("Send answer")}
          onSend={async (text) => {
            await communityApi.answer(question.id, text);
            await onChanged();
            setAnswering(false);
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setAnswering(true)}
          className="text-xs font-semibold text-[#C26227] hover:underline dark:text-[#EF863E]"
        >
          {t("Answer")}
        </button>
      )}
      <ConfirmationDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={removing?.kind === "questions" ? t("Remove this question?") : t("Remove this answer?")}
        description={
          removing?.kind === "questions"
            ? t("Its answers are removed too. This cannot be undone.")
            : t("This cannot be undone.")
        }
        confirmLabel={t("Yes, remove it")}
        cancelLabel={t("Keep it")}
        variant="destructive"
        onConfirm={async () => {
          if (!removing) return;
          await communityApi.remove(removing.kind, removing.id);
          await onChanged();
        }}
      />
    </div>
  );
}
