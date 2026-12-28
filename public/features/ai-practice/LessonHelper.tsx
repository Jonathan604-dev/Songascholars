"use client";

import * as React from "react";
import { MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AiChat, AiNotice, SupportNotice } from "@/features/ai-practice/AiChat";
import { aiPracticeApi, type AiMessage } from "@/lib/api/ai-practice-api";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** Answers questions about one lesson. Hidden when the AI is not available for the student. */
export function LessonHelper({
  cohortId,
  programName,
  lesson,
}: {
  cohortId: string;
  programName: string;
  lesson: { id: string; title: string };
}) {
  const { t } = useLanguage();
  const [available, setAvailable] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    aiPracticeApi
      .getMine()
      .then((res) => {
        if (active) setAvailable(res.programs.some((p) => p.name === programName));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [programName]);

  if (!available) return null;
  return (
    <>
      <SecondaryButton type="button" size="sm" onClick={() => setOpen(true)}>
        <MessageSquare className="h-4 w-4" />
        <span>{t("Ask about this lesson")}</span>
      </SecondaryButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("Study helper")}</DialogTitle>
            <DialogDescription>{t("Ask about “")}{lesson.title}&rdquo;.</DialogDescription>
          </DialogHeader>
          {/* A new lesson starts a new chat. */}
          <HelperChat key={lesson.id} cohortId={cohortId} lessonId={lesson.id} />
          <AiNotice />
        </DialogContent>
      </Dialog>
    </>
  );
}

function HelperChat({ cohortId, lessonId }: { cohortId: string; lessonId: string }) {
  const { t } = useLanguage();
  const [messages, setMessages] = React.useState<AiMessage[]>([]);
  const [conversationId, setConversationId] = React.useState<string>();
  const [concern, setConcern] = React.useState(false);

  return (
    <div className="space-y-4">
      {concern && <SupportNotice />}
      <AiChat
        messages={messages}
        aiName={t("Study helper")}
        placeholder={t("For example: Can you explain this with an example?")}
        onSend={async (message) => {
          try {
            const res = await aiPracticeApi.askHelper({
              cohortId,
              lessonId,
              message,
              ...(conversationId ? { conversationId } : {}),
            });
            setConversationId(res.conversationId);
            setConcern((c) => c || res.concern);
            setMessages((prev) => [
              ...prev,
              { role: "student", content: message },
              { role: "ai", content: res.reply },
            ]);
            return true;
          } catch (err) {
            toast.error(err instanceof Error && err.message ? err.message : t("Please try again."));
            return false;
          }
        }}
      />
    </div>
  );
}
