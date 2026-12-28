"use client";

import * as React from "react";
import Link from "next/link";
import { LifeBuoy, Send } from "lucide-react";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { Textarea } from "@/components/ui/textarea";
import type { AiMessage } from "@/lib/api/ai-practice-api";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** Shown wherever students talk to the AI. */
export function AiNotice() {
  const { t } = useLanguage();
  return (
    <p className="text-xs leading-relaxed text-[#64748B]">
      {t("You are talking to an AI, not a person, and it can be wrong. Your messages go to an outside AI company, without your name or contact details. Please do not write private information. If a message suggests that you are in danger, Songa staff can read the chat so they can help you.")}
    </p>
  );
}

/** Shown when a student may be in danger. */
export function SupportNotice() {
  const { t } = useLanguage();
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-[#EF863E] p-4 text-sm text-[#14265B] dark:text-slate-100"
    >
      <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0 text-[#EF863E]" />
      <p>
        {t("If you are in danger or someone is hurting you, please talk to an adult you trust now. The Songa team was told and wants to help.")}{" "}
        <Link href="/applicant/support" className="font-semibold underline">
          {t("Contact the Songa team")}
        </Link>
      </p>
    </div>
  );
}

export function AiMessages({ messages, aiName }: { messages: AiMessage[]; aiName: string }) {
  const { t } = useLanguage();
  return (
    <ol className="space-y-3">
      {messages.map((m, i) => (
        <li
          key={i}
          className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-4 py-2.5 text-sm ${
            m.role === "student"
              ? "ml-auto bg-[#14265B] text-white"
              : "bg-[#F1F5F9] text-[#1E293B] dark:bg-slate-800 dark:text-slate-100"
          }`}
        >
          <span className="sr-only">{m.role === "student" ? t("Student: ") : `${aiName}: `}</span>
          {m.content}
        </li>
      ))}
    </ol>
  );
}

export function AiChat({
  messages,
  aiName,
  placeholder,
  onSend,
  disabled = false,
  draft,
}: {
  messages: AiMessage[];
  aiName: string;
  placeholder: string;
  /** Resolves to false when sending failed, so the text is put back. */
  onSend: (text: string) => Promise<boolean>;
  disabled?: boolean;
  /** Keeps a message that is not sent yet when the page is closed or loaded again. */
  draft?: { read: () => string | null; write: (value: string | null) => void };
}) {
  const { t } = useLanguage();
  const [text, setText] = React.useState(() => draft?.read() ?? "");
  const [waitingFor, setWaitingFor] = React.useState<string | null>(null);
  const end = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages.length, waitingFor]);

  const send = async () => {
    const message = text.trim();
    if (!message || waitingFor || disabled) return;
    setWaitingFor(message);
    setText("");
    const ok = await onSend(message);
    if (ok) draft?.write(null);
    else setText((current) => current || message);
    setWaitingFor(null);
  };

  return (
    <div className="space-y-4">
      <div className="max-h-[50dvh] min-h-[160px] overflow-y-auto pr-1" aria-live="polite">
        <AiMessages
          aiName={aiName}
          messages={
            waitingFor ? [...messages, { role: "student", content: waitingFor }] : messages
          }
        />
        {waitingFor && <p className="mt-3 text-xs text-[#64748B]">{aiName}{" "}{t("is writing...")}</p>}
        <div ref={end} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-end gap-2"
      >
        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            draft?.write(e.target.value || null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          rows={2}
          maxLength={1500}
          disabled={disabled}
          placeholder={t(placeholder)}
          aria-label={t("Your message")}
          className="min-h-[60px]"
        />
        <PrimaryButton
          type="submit"
          size="sm"
          disabled={disabled || waitingFor !== null || !text.trim()}
        >
          <Send className="h-4 w-4" />
          <span>{t("Send")}</span>
        </PrimaryButton>
      </form>
    </div>
  );
}
