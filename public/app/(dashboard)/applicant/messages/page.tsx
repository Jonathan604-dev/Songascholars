"use client";

import * as React from "react";
import { Mail, Send } from "lucide-react";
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
import { formatDateTime } from "@/lib/utils/formatters";

export default function ApplicantMessagesPage() {
  const { user, data, loading, reload } = useStudentWorkspace();
  const [recipientId, setRecipientId] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const mentors = React.useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; email: string; cohortName: string }
    >();
    for (const c of data?.enrolledCourses ?? []) {
      for (const m of c.mentors) {
        if (!map.has(m.id)) {
          map.set(m.id, {
            id: m.id,
            name: m.name,
            email: m.email,
            cohortName: c.cohortName,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [data?.enrolledCourses]);

  React.useEffect(() => {
    if (!recipientId && mentors[0]?.id) {
      setRecipientId(mentors[0].id);
    }
  }, [recipientId, mentors]);

  const messages = data?.messages ?? [];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || !subject.trim() || !body.trim()) {
      toast.error("Please select a mentor and enter subject and message.");
      return;
    }
    setSending(true);
    try {
      await liveLearningApi.sendDirectMessage({
        recipientId,
        subject: subject.trim(),
        body: body.trim(),
      });
      await reload(true);
      setSubject("");
      setBody("");
      toast.success("Message sent.");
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
      <DashboardShell role="applicant" pageTitle="Messages & Mentor Q&A">
        {loading && !data ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-64 w-full rounded-[12px]" />
            <Skeleton className="h-64 w-full rounded-[12px]" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg text-[#14265B]">
                  <Mail className="h-5 w-5 text-[#EF863E]" />
                  <span>Message a Mentor</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {mentors.length === 0 ? (
                  <p className="py-6 text-sm text-[#64748B]">
                    Once you are enrolled in a cohort with an assigned mentor,
                    you can message them directly here.
                  </p>
                ) : (
                  <form onSubmit={handleSend} className="space-y-4">
                    <FormField id="msg-to" label="Recipient Mentor" required>
                      <Select value={recipientId} onValueChange={setRecipientId}>
                        <SelectTrigger id="msg-to">
                          <SelectValue placeholder="Choose a mentor" />
                        </SelectTrigger>
                        <SelectContent>
                          {mentors.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.name} ({m.cohortName})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>
                    <FormField id="msg-subj" label="Subject" required>
                      <Input
                        id="msg-subj"
                        placeholder="e.g. Question about assignment"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                      />
                    </FormField>
                    <FormField id="msg-body" label="Message" required>
                      <Textarea
                        id="msg-body"
                        rows={5}
                        placeholder="Write your question or update..."
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                      />
                    </FormField>
                    <PrimaryButton
                      type="submit"
                      size="sm"
                      loading={sending}
                      className="w-full"
                    >
                      <Send className="h-4 w-4" />
                      <span>Send Message</span>
                    </PrimaryButton>
                  </form>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle className="text-lg text-[#14265B]">
                  Conversation History ({messages.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {messages.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#64748B]">
                    No messages yet.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isSent = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant={isSent ? "default" : "orange"}>
                              {isSent ? "Sent" : "Received"}
                            </Badge>
                            <span className="text-xs font-semibold text-[#14265B]">
                              {isSent
                                ? `To: ${m.recipientName}`
                                : `From: ${m.senderName}`}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#64748B]">
                            {formatDateTime(m.createdAt)}
                          </span>
                        </div>
                        <p className="font-serif text-sm font-bold text-[#14265B]">
                          {m.subject}
                        </p>
                        <p className="whitespace-pre-line text-sm text-[#475569]">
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
