"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, CheckCheck, MessageSquare, Search, Send, User } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  roleName,
  shownSubject,
  toConversations,
  type ChatContact,
  type ChatMessage,
  type Conversation,
} from "@/features/messages/conversations";
import { useDraft } from "@/features/student/useDraft";
import { liveLearningApi } from "@/lib/api/live-services";
import { useLive } from "@/lib/realtime/useLive";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime, formatPersonName } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

const CONTACTS_SHOWN = 8;

function PersonButton({
  name,
  line,
  detail,
  unread = 0,
  active,
  onClick,
}: {
  name: string;
  line: string;
  detail?: string;
  unread?: number;
  active: boolean;
  onClick: () => void;
}) {
  const { t } = useLanguage();
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active || undefined}
        className={`w-full border-l-4 px-4 py-3 text-left transition-colors ${
          active
            ? "border-l-[#EF863E] bg-slate-100 dark:bg-slate-800"
            : "border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50"
        }`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-bold text-[#14265B]">{name}</span>
          {unread > 0 && (
            <span className="shrink-0 rounded-full bg-[#C26227] px-2 py-0.5 text-[11px] font-bold text-white">
              {unread}
              <span className="sr-only">{" "}{t("new")}</span>
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-xs text-[#64748B]">{line}</span>
        {detail && <span className="mt-0.5 block text-[11px] text-[#64748B]">{detail}</span>}
      </button>
    </li>
  );
}

function Chat({
  person,
  myId,
  onBack,
  onSent,
}: {
  person: Conversation;
  myId: string;
  onBack: () => void;
  onSent: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const draft = useDraft<string>(`chat:${person.id}`);
  const [text, setText] = React.useState(() => draft.read() ?? "");
  const [sending, setSending] = React.useState<string | null>(null);
  const box = React.useRef<HTMLDivElement>(null);
  const count = person.messages.length;

  React.useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count, sending]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(body);
    setText("");
    try {
      await liveLearningApi.sendDirectMessage({ recipientId: person.id, body });
      draft.write(null);
      await onSent();
    } catch (err) {
      // Nothing is lost: the words go back into the box.
      setText((current) => current || body);
      toast.error(err instanceof Error && err.message ? err.message : t("Could not send. Please try again."));
    } finally {
      setSending(null);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onBack}
          aria-label={t("Back to all chats")}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#14265B] text-white">
          <User className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-[#14265B]">{formatPersonName(person.name)}</h2>
          <p className="truncate text-xs text-[#64748B]">
            {[roleName(person.role), person.label].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      <div ref={box} className="flex-1 overflow-y-auto p-4" aria-live="polite">
        {count === 0 && !sending ? (
          <p className="py-10 text-center text-sm text-[#64748B]">
            {t("No messages yet. Write the first one below.")}
          </p>
        ) : (
          <ol className="space-y-3">
            {person.messages.map((m, i) => {
              const mine = m.senderId === myId;
              const subject = shownSubject(m, person.messages[i - 1]);
              return (
                <li key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-4 py-2.5 text-sm ${
                      mine
                        ? "bg-[#14265B] text-white"
                        : "bg-[#F1F5F9] text-[#1E293B] dark:bg-slate-800"
                    }`}
                  >
                    {subject && <span className="mb-1 block text-xs font-bold">{subject}</span>}
                    {m.body}
                  </div>
                  <span className="mt-1 inline-flex items-center gap-1 px-1 text-[11px] text-[#64748B]">
                    {formatDateTime(m.createdAt)}
                    {mine &&
                      (m.readAt ? (
                        <span className="inline-flex items-center gap-0.5 text-[#047857]">
                          <CheckCheck className="h-3.5 w-3.5" />{" "}{t("Read")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5">
                          <Check className="h-3.5 w-3.5" />{" "}{t("Sent")}
                        </span>
                      ))}
                  </span>
                </li>
              );
            })}
            {sending && (
              <li className="flex flex-col items-end">
                <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-xl bg-[#14265B] px-4 py-2.5 text-sm text-white opacity-70">
                  {sending}
                </div>
                <span className="mt-1 px-1 text-[11px] text-[#64748B]">{t("Sending...")}</span>
              </li>
            )}
          </ol>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-end gap-2 border-t border-[#E5E7EB] p-3"
      >
        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            draft.write(e.target.value || null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder={t("Write a message...")}
          aria-label={t("Your message")}
          className="min-h-[56px]"
        />
        <PrimaryButton type="submit" size="sm" disabled={sending !== null || !text.trim()}>
          <Send className="h-4 w-4" />
          <span>{t("Send")}</span>
        </PrimaryButton>
      </form>
    </>
  );
}

/** Chats between learners and staff. Every portal uses the same view. */
export function ChatView() {
  const { t } = useLanguage();
  const user = getActiveDemoUser(useDemoStore());
  const myId = user?.id ?? "";
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedId = params.get("with") ?? params.get("to");
  const [search, setSearch] = React.useState("");

  const { data, error, reload } = useLive(
    myId || null,
    async (fresh) => {
      const [messages, contacts] = await Promise.all([
        liveLearningApi.listDirectMessages<{ items: ChatMessage[] }>(myId, fresh),
        liveLearningApi.listMessageContacts<{ items: ChatContact[] }>(myId, fresh),
      ]);
      return { messages: messages.items ?? [], contacts: contacts.items ?? [] };
    },
    ["messages"]
  );

  const chats = React.useMemo(
    () => toConversations(data?.messages ?? [], data?.contacts ?? [], myId),
    [data, myId]
  );
  const contact = data?.contacts.find((c) => c.id === selectedId);
  const open: Conversation | null =
    chats.find((c) => c.id === selectedId) ??
    (contact ? { ...contact, messages: [], unread: 0 } : null);

  const choose = (id: string | null) =>
    router.replace(id ? `${pathname}?with=${id}` : pathname, { scroll: false });

  // Reading a chat marks it as read, but not while the page is hidden behind another tab.
  const openId = open?.id;
  const unread = open?.unread ?? 0;
  React.useEffect(() => {
    if (!openId || unread === 0) return;
    const mark = () => {
      if (document.hidden) return;
      liveLearningApi
        .markConversationRead(openId)
        .then(() => reload(true))
        .catch(() => undefined);
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [openId, unread, reload]);

  if (!data) {
    if (error) {
      return (
        <ErrorState
          title={t("Could not load your messages")}
          message={t(error)}
          onRetry={() => void reload(true)}
        />
      );
    }
    return (
      <div className="grid gap-4 lg:grid-cols-3" aria-busy="true">
        <Skeleton className="h-[480px] rounded-[12px]" />
        <Skeleton className="hidden h-[480px] rounded-[12px] lg:col-span-2 lg:block" />
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const shownChats = chats.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.messages.some((m) => m.body.toLowerCase().includes(q))
  );
  const others = data.contacts.filter(
    (c) =>
      !chats.some((chat) => chat.id === c.id) &&
      (!q || `${c.name} ${c.label} ${roleName(c.role)}`.toLowerCase().includes(q))
  );
  const totalUnread = chats.reduce((sum, c) => sum + c.unread, 0);

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="text-sm text-[#B91C1C]">
          {t("Could not load new messages.")}{" "}
          <button type="button" className="font-bold underline" onClick={() => void reload(true)}>
            {t("Try again")}
          </button>
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card
          className={`h-[calc(100dvh-230px)] min-h-[360px] lg:h-[calc(100dvh-190px)] lg:min-h-[440px] flex-col overflow-hidden lg:flex ${
            open ? "hidden" : "flex"
          }`}
        >
          <div className="space-y-2 border-b border-[#E5E7EB] p-3">
            <p className="text-sm font-bold text-[#14265B]">
              {totalUnread === 0
                ? t("Chats")
                : t("{0} new {1}", totalUnread, totalUnread === 1 ? "message" : "messages")}
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("Search people or messages...")}
                aria-label={t("Search people or messages")}
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {shownChats.length > 0 && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {shownChats.map((c) => {
                  const last = c.messages[c.messages.length - 1];
                  return (
                    <PersonButton
                      key={c.id}
                      name={formatPersonName(c.name)}
                      line={`${last?.senderId === myId ? "You: " : ""}${last?.body ?? ""}`}
                      detail={formatDateTime(last?.createdAt)}
                      unread={c.unread}
                      active={c.id === open?.id}
                      onClick={() => choose(c.id)}
                    />
                  );
                })}
              </ul>
            )}
            {others.length > 0 && (
              <>
                <p className="bg-[#F8FAFC] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  {t("Start a new chat")}
                </p>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {others.slice(0, CONTACTS_SHOWN).map((c) => (
                    <PersonButton
                      key={c.id}
                      name={formatPersonName(c.name)}
                      line={[roleName(c.role), c.label].filter(Boolean).join(" · ")}
                      active={c.id === open?.id}
                      onClick={() => choose(c.id)}
                    />
                  ))}
                </ul>
                {others.length > CONTACTS_SHOWN && (
                  <p className="px-4 py-3 text-xs text-[#64748B]">
                    {others.length - CONTACTS_SHOWN}{" "}{t("more. Search for a name to find them.")}
                  </p>
                )}
              </>
            )}
            {shownChats.length + others.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-[#64748B]">
                {q ? t("Nobody matches your search.") : t("There is nobody to write to yet.")}
              </p>
            )}
          </div>
        </Card>

        <Card
          className={`h-[calc(100dvh-230px)] min-h-[360px] lg:h-[calc(100dvh-190px)] lg:min-h-[440px] flex-col overflow-hidden lg:col-span-2 lg:flex ${
            open ? "flex" : "hidden"
          }`}
        >
          {open ? (
            <Chat
              key={open.id}
              person={open}
              myId={myId}
              onBack={() => choose(null)}
              onSent={() => reload(true)}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" />}
                title={t("Choose a person")}
                description={t("Press a name on the left to read and write messages.")}
                className="w-full border-0 bg-transparent"
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
