"use client";

import * as React from "react";
import {
  CheckCheck,
  Inbox,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Send,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { liveLearningApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import {
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatDateTime } from "@/lib/utils/formatters";

interface DirectMessageRow {
  id: string;
  senderId: string;
  recipientId: string;
  senderName: string;
  senderEmail: string;
  senderRole: string;
  recipientName: string;
  recipientEmail: string;
  recipientRole: string;
  subject: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

interface ContactOption {
  id: string;
  name: string;
  email: string;
  role: string;
  label: string;
}

interface ThreadSummary {
  peerId: string;
  peerName: string;
  peerEmail: string;
  peerRole: string;
  latestMessage: DirectMessageRow;
  unreadCount: number;
  messages: DirectMessageRow[];
}

export default function CoordinatorMessagesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [loading, setLoading] = React.useState(true);
  const [messages, setMessages] = React.useState<DirectMessageRow[]>([]);
  const [contacts, setContacts] = React.useState<ContactOption[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedPeerId, setSelectedPeerId] = React.useState<string | null>(null);

  // Quick reply state
  const [replySubject, setReplySubject] = React.useState("");
  const [replyBody, setReplyBody] = React.useState("");
  const [sendingReply, setSendingReply] = React.useState(false);

  // New message modal
  const [composeOpen, setComposeOpen] = React.useState(false);
  const [composeRecipientId, setComposeRecipientId] = React.useState("");
  const [composeSubject, setComposeSubject] = React.useState("");
  const [composeBody, setComposeBody] = React.useState("");
  const [sendingCompose, setSendingCompose] = React.useState(false);

  const loadInbox = React.useCallback(
    async (forceFresh = false) => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      try {
        const [msgRes, contactRes] = await Promise.all([
          liveLearningApi.listDirectMessages<{ items: DirectMessageRow[] }>(
            user.id,
            forceFresh
          ),
          liveLearningApi.listMessageContacts<{ items: ContactOption[] }>(
            user.id,
            forceFresh
          ),
        ]);
        setMessages(msgRes?.items ?? []);
        setContacts(contactRes?.items ?? []);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not load messages."
        );
      } finally {
        setLoading(false);
      }
    },
    [user?.id]
  );

  React.useEffect(() => {
    void loadInbox(false);
  }, [loadInbox]);

  // Silent real-time Socket.IO sync so admins see new applicant messages immediately
  React.useEffect(() => {
    const unsubCache = subscribeCacheInvalidation((event) => {
      if (event.entity === "learning") {
        void loadInbox(true);
      }
    });
    const unsubNotif = subscribeLiveNotifications((payload) => {
      void loadInbox(true);
      if (payload?.category === "Message") {
        toast.info(
          payload.senderName
            ? `New message from ${String(payload.senderName)}`
            : "New learner message received"
        );
      }
    });
    return () => {
      unsubCache();
      unsubNotif();
    };
  }, [loadInbox]);

  // Group messages into per-learner conversation threads
  const threads = React.useMemo(() => {
    if (!user?.id) return [] as ThreadSummary[];
    const map = new Map<string, ThreadSummary>();
    for (const m of messages) {
      const isIncoming = m.recipientId === user.id;
      const peerId = isIncoming ? m.senderId : m.recipientId;
      const peerName = isIncoming ? m.senderName : m.recipientName;
      const peerEmail = isIncoming ? m.senderEmail : m.recipientEmail;
      const peerRole = isIncoming ? m.senderRole : m.recipientRole;

      const existing = map.get(peerId);
      if (!existing) {
        map.set(peerId, {
          peerId,
          peerName,
          peerEmail,
          peerRole,
          latestMessage: m,
          unreadCount: isIncoming && !m.readAt ? 1 : 0,
          messages: [m],
        });
      } else {
        existing.messages.push(m);
        if (isIncoming && !m.readAt) existing.unreadCount += 1;
        if (
          new Date(m.createdAt).getTime() >
          new Date(existing.latestMessage.createdAt).getTime()
        ) {
          existing.latestMessage = m;
        }
      }
    }

    const list = Array.from(map.values());
    for (const t of list) {
      t.messages.sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    }
    list.sort(
      (a, b) =>
        new Date(b.latestMessage.createdAt).getTime() -
        new Date(a.latestMessage.createdAt).getTime()
    );
    return list;
  }, [messages, user?.id]);

  // Auto-select first thread
  React.useEffect(() => {
    if (!selectedPeerId && threads[0]?.peerId) {
      setSelectedPeerId(threads[0].peerId);
    }
  }, [selectedPeerId, threads]);

  const activeThread = React.useMemo(
    () => threads.find((t) => t.peerId === selectedPeerId) ?? null,
    [threads, selectedPeerId]
  );

  // Mark unread incoming messages as read when admin opens a conversation
  React.useEffect(() => {
    if (!activeThread || !user?.id) return;
    const unreadIncoming = activeThread.messages.filter(
      (m) => m.recipientId === user.id && !m.readAt
    );
    if (unreadIncoming.length === 0) return;

    void Promise.all(
      unreadIncoming.map((m) =>
        liveLearningApi.markDirectMessageRead(m.id).catch(() => undefined)
      )
    ).then(() => {
      setMessages((prev) =>
        prev.map((m) =>
          unreadIncoming.some((u) => u.id === m.id)
            ? { ...m, readAt: new Date().toISOString() }
            : m
        )
      );
    });
  }, [activeThread, user?.id]);

  const filteredThreads = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.peerName.toLowerCase().includes(q) ||
        t.peerEmail.toLowerCase().includes(q) ||
        t.latestMessage.subject.toLowerCase().includes(q) ||
        t.latestMessage.body.toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  const totalUnread = threads.reduce((sum, t) => sum + t.unreadCount, 0);
  const sentCount = messages.filter((m) => m.senderId === user?.id).length;

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyBody.trim()) return;

    const subjectToSend =
      replySubject.trim() ||
      (activeThread.latestMessage.subject.startsWith("Re:")
        ? activeThread.latestMessage.subject
        : `Re: ${activeThread.latestMessage.subject}`);

    setSendingReply(true);
    try {
      await liveLearningApi.sendDirectMessage({
        recipientId: activeThread.peerId,
        subject: subjectToSend,
        body: replyBody.trim(),
      });
      await invalidateEntityCache("learning");
      await loadInbox(true);
      setReplyBody("");
      setReplySubject("");
      toast.success(`Reply sent to ${activeThread.peerName}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not send reply."
      );
    } finally {
      setSendingReply(false);
    }
  };

  const handleComposeSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeRecipientId || !composeSubject.trim() || !composeBody.trim()) {
      toast.error("Please choose a recipient and fill in subject and message.");
      return;
    }
    setSendingCompose(true);
    try {
      await liveLearningApi.sendDirectMessage({
        recipientId: composeRecipientId,
        subject: composeSubject.trim(),
        body: composeBody.trim(),
      });
      await invalidateEntityCache("learning");
      await loadInbox(true);
      setSelectedPeerId(composeRecipientId);
      setComposeOpen(false);
      setComposeSubject("");
      setComposeBody("");
      toast.success("Message sent to learner.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setSendingCompose(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Messages">
        {loading ? (
          <div className="space-y-4" aria-busy="true">
            <div className="grid gap-4 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-12">
              <Skeleton className="h-[520px] lg:col-span-4 rounded-xl" />
              <Skeleton className="h-[520px] lg:col-span-8 rounded-xl" />
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
                  Learner &amp; Applicant Messages
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Receive incoming questions from applicants and learners in real time and reply immediately.
                </p>
              </div>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => {
                  setComposeRecipientId(contacts[0]?.id ?? "");
                  setComposeSubject("");
                  setComposeBody("");
                  setComposeOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                New Message
              </PrimaryButton>
            </div>

            {/* 3 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Conversations
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B] dark:text-slate-100">
                      {threads.length}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-[#14265B] dark:text-slate-100">
                    <MessageSquare className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Unread Messages
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#EF863E]">
                      {totalUnread}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#EF863E]">
                    <Inbox className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Replies Sent
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-emerald-700 dark:text-emerald-400">
                      {sentCount}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                    <Send className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* 2-Column Real-Time Conversation Workspace */}
            <div className="grid gap-4 lg:grid-cols-12 items-start">
              {/* Left: Conversations List */}
              <Card className="lg:col-span-4 border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="border-b border-[#E5E7EB] dark:border-slate-800 p-3.5 space-y-2.5">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                    Inbox Threads ({filteredThreads.length})
                  </CardTitle>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search learners or messages..."
                      className="pl-8 h-8 text-xs bg-white dark:bg-slate-900"
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-0 max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredThreads.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <Mail className="mx-auto h-8 w-8 text-slate-400" />
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No conversations yet. When applicants message you, their threads appear here instantly.
                      </p>
                    </div>
                  ) : (
                    filteredThreads.map((thread) => {
                      const active = thread.peerId === selectedPeerId;
                      return (
                        <button
                          key={thread.peerId}
                          type="button"
                          onClick={() => setSelectedPeerId(thread.peerId)}
                          className={cn(
                            "w-full p-3.5 text-left transition-colors space-y-1",
                            active
                              ? "bg-[#14265B]/10 dark:bg-slate-800 border-l-4 border-l-[#EF863E]"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#14265B] dark:text-slate-100 truncate">
                              {thread.peerName}
                            </p>
                            {thread.unreadCount > 0 && (
                              <Badge className="bg-[#EF863E] text-white text-[10px] px-1.5 py-0">
                                {thread.unreadCount}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {thread.latestMessage.subject}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            {thread.latestMessage.body}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {formatDateTime(thread.latestMessage.createdAt)}
                          </p>
                        </button>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* Right: Active Thread & Instant Reply Box */}
              <Card className="lg:col-span-8 border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[540px]">
                {!activeThread ? (
                  <CardContent className="flex-1 flex flex-col items-center justify-center py-16 text-center space-y-2">
                    <MessageSquare className="h-10 w-10 text-slate-400" />
                    <p className="font-semibold text-sm text-[#14265B] dark:text-slate-100">
                      Select a conversation to read and reply
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Or click &ldquo;New Message&rdquo; to message any applicant or participant in your program.
                    </p>
                  </CardContent>
                ) : (
                  <>
                    <CardHeader className="border-b border-[#E5E7EB] dark:border-slate-800 py-3.5 px-5 flex flex-row items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#14265B] text-white">
                          <User className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#14265B] dark:text-slate-100 truncate">
                            {activeThread.peerName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {activeThread.peerEmail} · {activeThread.peerRole}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[11px]">
                        {activeThread.messages.length}{" "}
                        {activeThread.messages.length === 1
                          ? "message"
                          : "messages"}
                      </Badge>
                    </CardHeader>

                    {/* Messages History */}
                    <CardContent className="flex-1 p-5 space-y-3 max-h-[380px] overflow-y-auto">
                      {activeThread.messages.map((m) => {
                        const mine = m.senderId === user?.id;
                        return (
                          <div
                            key={m.id}
                            className={cn(
                              "flex flex-col max-w-[85%] space-y-1",
                              mine ? "ml-auto items-end" : "mr-auto items-start"
                            )}
                          >
                            <div
                              className={cn(
                                "rounded-xl px-4 py-3 text-xs space-y-1",
                                mine
                                  ? "bg-[#14265B] text-white"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                              )}
                            >
                              <p
                                className={cn(
                                  "font-bold text-[11px]",
                                  mine
                                    ? "text-[#EF863E]"
                                    : "text-[#14265B] dark:text-[#EF863E]"
                                )}
                              >
                                {m.subject}
                              </p>
                              <p className="whitespace-pre-wrap leading-relaxed">
                                {m.body}
                              </p>
                            </div>
                            <span className="flex items-center gap-1 text-[10px] text-slate-400 px-1">
                              {formatDateTime(m.createdAt)}
                              {mine && m.readAt && (
                                <CheckCheck className="h-3 w-3 text-emerald-600" />
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </CardContent>

                    {/* Instant Reply Composer */}
                    <form
                      onSubmit={handleSendReply}
                      className="border-t border-[#E5E7EB] dark:border-slate-800 p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/60"
                    >
                      <Input
                        value={replySubject}
                        onChange={(e) => setReplySubject(e.target.value)}
                        placeholder={`Subject (defaults to: Re: ${activeThread.latestMessage.subject})`}
                        className="h-8 text-xs bg-white dark:bg-slate-900"
                      />
                      <div className="flex gap-2 items-end">
                        <Textarea
                          rows={2}
                          value={replyBody}
                          onChange={(e) => setReplyBody(e.target.value)}
                          placeholder={`Reply to ${activeThread.peerName}...`}
                          className="text-xs bg-white dark:bg-slate-900 flex-1"
                          required
                        />
                        <PrimaryButton
                          type="submit"
                          size="sm"
                          disabled={sendingReply || !replyBody.trim()}
                          className="gap-1.5 shrink-0"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {sendingReply ? "Sending..." : "Send Reply"}
                        </PrimaryButton>
                      </div>
                    </form>
                  </>
                )}
              </Card>
            </div>
          </div>
        )}

        {/* Compose New Message Modal */}
        <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-[#14265B] dark:text-slate-100">
                New Message to Learner / Applicant
              </DialogTitle>
              <DialogDescription>
                Send a direct message that delivers immediately to the learner&rsquo;s Messages inbox.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleComposeSend} className="space-y-4">
              <FormField id="adm-msg-to" label="Recipient" required>
                <Select
                  value={composeRecipientId}
                  onValueChange={setComposeRecipientId}
                >
                  <SelectTrigger id="adm-msg-to">
                    <SelectValue placeholder="Choose a learner or applicant" />
                  </SelectTrigger>
                  <SelectContent>
                    {contacts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} ({c.label})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="adm-msg-sub" label="Subject" required>
                <Input
                  id="adm-msg-sub"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="e.g. Course welcome or application update"
                  required
                />
              </FormField>
              <FormField id="adm-msg-body" label="Message" required>
                <Textarea
                  id="adm-msg-body"
                  rows={4}
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Write your message..."
                  required
                />
              </FormField>
              <DialogFooter>
                <SecondaryButton
                  type="button"
                  onClick={() => setComposeOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  disabled={sendingCompose || contacts.length === 0}
                  className="gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingCompose ? "Sending..." : "Send Message"}
                </PrimaryButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
