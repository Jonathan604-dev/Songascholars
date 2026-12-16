"use client";

import * as React from "react";
import { CheckCheck, Mail, Send, User } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { subscribeLiveNotifications } from "@/lib/realtime/socket-client";
import { cn } from "@/lib/utils/cn";
import { formatDateTime } from "@/lib/utils/formatters";

interface ContactOption {
  id: string;
  name: string;
  email: string;
  role: string;
  label: string;
}

export default function ApplicantMessagesPage() {
  const { user, data, loading, reload } = useStudentWorkspace();
  const [contacts, setContacts] = React.useState<ContactOption[]>([]);
  const [loadingContacts, setLoadingContacts] = React.useState(true);
  const [recipientId, setRecipientId] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const loadContacts = React.useCallback(async () => {
    if (!user?.id) {
      setLoadingContacts(false);
      return;
    }
    try {
      const res = await liveLearningApi.listMessageContacts<{
        items: ContactOption[];
      }>(user.id, false);
      setContacts(res?.items ?? []);
    } catch {
      // Fallback gracefully to mentors from enrolledCourses if needed
    } finally {
      setLoadingContacts(false);
    }
  }, [user?.id]);

  React.useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  // Listen for live admin/mentor replies over Socket.IO
  React.useEffect(() => {
    const unsub = subscribeLiveNotifications((payload) => {
      if (payload?.category === "Message") {
        void reload(true);
        toast.info(
          payload.senderName
            ? `New reply from ${String(payload.senderName)}`
            : "New message reply received"
        );
      }
    });
    return unsub;
  }, [reload]);

  const mergedContacts = React.useMemo(() => {
    const map = new Map<string, ContactOption>();
    for (const c of contacts) {
      map.set(c.id, c);
    }
    for (const course of data?.enrolledCourses ?? []) {
      for (const m of course.mentors) {
        if (!map.has(m.id)) {
          map.set(m.id, {
            id: m.id,
            name: m.name,
            email: m.email,
            role: "mentor",
            label: `Mentor · ${course.cohortName}`,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [contacts, data?.enrolledCourses]);

  React.useEffect(() => {
    if (!recipientId && mergedContacts[0]?.id) {
      setRecipientId(mergedContacts[0].id);
    }
  }, [recipientId, mergedContacts]);

  const messages = data?.messages ?? [];

  // Mark unread incoming messages as read automatically
  React.useEffect(() => {
    if (!user?.id || messages.length === 0) return;
    const unread = messages.filter(
      (m) => m.recipientId === user.id && !m.readAt
    );
    if (unread.length === 0) return;
    void Promise.all(
      unread.map((m) =>
        liveLearningApi.markDirectMessageRead(m.id).catch(() => undefined)
      )
    );
  }, [messages, user?.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || !subject.trim() || !body.trim()) {
      toast.error("Please select a recipient and enter subject and message.");
      return;
    }
    setSending(true);
    try {
      await liveLearningApi.sendDirectMessage({
        recipientId,
        subject: subject.trim(),
        body: body.trim(),
      });
      await invalidateEntityCache("learning");
      await reload(true);
      setSubject("");
      setBody("");
      toast.success("Message sent. Your Program Admin / Mentor has been notified.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Messages">
        {loading && !data ? (
          <div className="grid gap-6 lg:grid-cols-5">
            <Skeleton className="h-80 lg:col-span-2 rounded-xl" />
            <Skeleton className="h-80 lg:col-span-3 rounded-xl" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-5 items-start">
            {/* Compose Card */}
            <Card className="lg:col-span-2 dark:bg-slate-900 border-t-4 border-t-[#EF863E]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-[#14265B] dark:text-slate-100">
                  <Mail className="h-5 w-5 text-[#EF863E]" />
                  <span>Message Program Admin or Mentor</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingContacts && mergedContacts.length === 0 ? (
                  <div className="space-y-3">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-24 w-full" />
                  </div>
                ) : mergedContacts.length === 0 ? (
                  <p className="py-6 text-xs text-[#64748B] dark:text-slate-400">
                    No recipients available yet. Please check back shortly.
                  </p>
                ) : (
                  <form onSubmit={handleSend} className="space-y-4">
                    <FormField
                      id="msg-to"
                      label="Recipient (Program Admin / Mentor)"
                      required
                    >
                      <Select value={recipientId} onValueChange={setRecipientId}>
                        <SelectTrigger id="msg-to">
                          <SelectValue placeholder="Choose recipient" />
                        </SelectTrigger>
                        <SelectContent>
                          {mergedContacts.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} — {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>
                    <FormField id="msg-subj" label="Subject" required>
                      <Input
                        id="msg-subj"
                        placeholder="e.g. Question about my course or application"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        required
                      />
                    </FormField>
                    <FormField id="msg-body" label="Message" required>
                      <Textarea
                        id="msg-body"
                        rows={5}
                        placeholder="Write your question or update..."
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        required
                      />
                    </FormField>
                    <PrimaryButton
                      type="submit"
                      size="sm"
                      disabled={sending}
                      className="w-full gap-1.5"
                    >
                      <Send className="h-4 w-4" />
                      {sending ? "Sending..." : "Send Message"}
                    </PrimaryButton>
                  </form>
                )}
              </CardContent>
            </Card>

            {/* Message History */}
            <Card className="lg:col-span-3 dark:bg-slate-900 border-t-4 border-t-[#14265B]">
              <CardHeader>
                <CardTitle className="text-base text-[#14265B] dark:text-slate-100">
                  Conversation History ({messages.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 max-h-[560px] overflow-y-auto">
                {messages.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <Mail className="mx-auto h-9 w-9 text-slate-400" />
                    <p className="text-xs text-[#64748B] dark:text-slate-400">
                      No messages yet. Send a message to your Program Admin or Mentor using the form on the left.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={cn(
                          "rounded-xl border p-3.5 space-y-1.5 text-xs",
                          isMine
                            ? "border-[#14265B]/20 bg-[#14265B]/5 dark:bg-slate-800/70"
                            : "border-[#EF863E]/30 bg-orange-50/40 dark:bg-slate-800"
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#14265B] text-white">
                              <User className="h-3.5 w-3.5" />
                            </span>
                            <span className="font-bold text-[#14265B] dark:text-slate-100">
                              {isMine
                                ? `To: ${m.recipientName || "Program Admin"}`
                                : `From: ${m.senderName || "Program Admin"}`}
                            </span>
                            <Badge
                              variant={isMine ? "outline" : "orange"}
                              className="text-[10px]"
                            >
                              {isMine ? "Sent" : "Reply"}
                            </Badge>
                          </div>
                          <span className="flex items-center gap-1 text-[10px] text-slate-500">
                            {formatDateTime(m.createdAt)}
                            {isMine && m.readAt && (
                              <CheckCheck className="h-3 w-3 text-emerald-600" />
                            )}
                          </span>
                        </div>
                        <p className="font-semibold text-[#14265B] dark:text-slate-100">
                          {m.subject}
                        </p>
                        <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {m.body}
                        </p>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
