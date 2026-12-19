"use client";

import * as React from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { EmptyState } from "@/components/shared/States";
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
import { Textarea } from "@/components/ui/textarea";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils/formatters";

export default function MentorMessagesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const recipients = React.useMemo(() => {
    const coordinators = state.db.users.filter(
      (u) => u.role === "coordinator" || u.role === "manager"
    );
    return [...scope.participants, ...coordinators];
  }, [scope.participants, state.db.users]);

  const [recipientId, setRecipientId] = React.useState(recipients[0]?.id ?? "");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const myMessages = React.useMemo(() => {
    return state.db.directMessages
      .filter(
        (m) => m.senderId === user?.id || m.recipientId === user?.id
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [state.db.directMessages, user?.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !recipientId || !subject.trim() || !body.trim()) {
      toast.error("Recipient, subject, and message are required.");
      return;
    }
    setSending(true);
    try {
      await learningService.sendMessage({
        senderId: user.id,
        recipientId,
        subject: subject.trim(),
        body: body.trim(),
      });
      setSubject("");
      setBody("");
      toast.success("In-app message sent (simulated locally store).");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Messages (In-App)">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Compose Message</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSend} className="space-y-4">
                <FormField id="msg-rec" label="Recipient" required>
                  <Select value={recipientId} onValueChange={setRecipientId}>
                    <SelectTrigger id="msg-rec">
                      <SelectValue placeholder="Choose participant or coordinator" />
                    </SelectTrigger>
                    <SelectContent>
                      {recipients.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.firstName} {r.lastName} ({r.role.replace(/_/g, " ")})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="msg-subj" label="Subject" required>
                  <Input
                    id="msg-subj"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </FormField>

                <FormField id="msg-body" label="Message" required>
                  <Textarea
                    id="msg-body"
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </FormField>

                <PrimaryButton type="submit" loading={sending}>
                  <Send className="h-4 w-4" />
                  <span>Send Message (Simulated)</span>
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Inbox &amp; Sent ({myMessages.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {myMessages.length === 0 ? (
                <EmptyState
                  title="No messages yet"
                  description="In-app messages with participants and coordinators appear here."
                />
              ) : (
                <ul className="space-y-3">
                  {myMessages.map((m) => {
                    const isSent = m.senderId === user?.id;
                    const peer = state.db.users.find(
                      (u) => u.id === (isSent ? m.recipientId : m.senderId)
                    );
                    return (
                      <li
                        key={m.id}
                        className="rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant={isSent ? "info" : "orange"}>
                            {isSent ? "Sent" : "Received"}
                          </Badge>
                          <span className="text-[#64748B]">
                            {formatDateTime(m.createdAt)}
                          </span>
                        </div>
                        <p className="font-bold text-[#14265B]">
                          {m.subject} ·{" "}
                          <span className="font-normal text-[#64748B]">
                            {isSent ? "To" : "From"}:{" "}
                            {peer ? `${peer.firstName} ${peer.lastName}` : "User"}
                          </span>
                        </p>
                        <p className="text-[#1E293B]">{m.body}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
