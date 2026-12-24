"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Headphones, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/features/student/useDraft";
import { MyRequests } from "@/features/support/MyRequests";
import { supportApi } from "@/lib/api/support-api";
import { brandConfig } from "@/lib/config/brand.config";
import { useLive } from "@/lib/realtime/useLive";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

const LEARNING_TIPS = [
  'When you finish a lesson, press "I finished this lesson" so the next one opens.',
  "Look at Live Classes to see when your next class is and to join it.",
  "Send your assignments before the due date so your teacher can answer in time.",
];

interface RequestDraft {
  subject: string;
  message: string;
}
const EMPTY: RequestDraft = { subject: "", message: "" };

function AskForHelp({ onSent }: { onSent: (id: string) => Promise<void> }) {
  const draft = useDraft<RequestDraft>("support:new");
  const [form, setForm] = React.useState<RequestDraft>(() => draft.read() ?? EMPTY);
  const [problems, setProblems] = React.useState<Partial<RequestDraft>>({});
  const [sending, setSending] = React.useState(false);

  const change = (patch: Partial<RequestDraft>) => {
    const next = { ...form, ...patch };
    setForm(next);
    setProblems({});
    draft.write(next.subject || next.message ? next : null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const subject = form.subject.trim();
    const message = form.message.trim();
    const found: Partial<RequestDraft> = {};
    if (subject.length < 3) found.subject = "Say in a few words what the problem is.";
    if (message.length < 10) found.message = "Please tell us a bit more, so we can help you.";
    setProblems(found);
    if (found.subject || found.message) return;

    setSending(true);
    try {
      const { ticketId } = await supportApi.create({ subject, message });
      setForm(EMPTY);
      draft.write(null);
      toast.success("Sent. The Songa team will answer you here.");
      await onSent(ticketId);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not send. Please try again."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="h-fit border-t-4 border-t-[#EF863E]">
      <CardHeader>
        <CardTitle className="text-lg text-[#14265B]">Ask for help</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField id="sup-subj" label="What is the problem?" required error={problems.subject}>
            <Input
              id="sup-subj"
              maxLength={200}
              placeholder="For example: a video does not play"
              value={form.subject}
              onChange={(e) => change({ subject: e.target.value })}
            />
          </FormField>
          <FormField id="sup-msg" label="Tell us what happened" required error={problems.message}>
            <Textarea
              id="sup-msg"
              rows={5}
              maxLength={4000}
              placeholder="Which page or lesson? What did you see?"
              value={form.message}
              onChange={(e) => change({ message: e.target.value })}
            />
          </FormField>
          <PrimaryButton type="submit" size="sm" loading={sending}>
            <Send className="h-4 w-4" />
            <span>Send</span>
          </PrimaryButton>
        </form>
      </CardContent>
    </Card>
  );
}

function SupportContent() {
  const user = getActiveDemoUser(useDemoStore());
  const router = useRouter();
  const openId = useSearchParams().get("request");
  const open = (id: string | null) =>
    router.replace(id ? `/applicant/support?request=${id}` : "/applicant/support", {
      scroll: false,
    });
  const { data, error, reload } = useLive(
    user?.id,
    async (fresh) => (await supportApi.listMine(user?.id ?? "", fresh)).items ?? [],
    ["support"]
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <AskForHelp
          key={user?.id}
          onSent={async (id) => {
            await reload(true);
            open(id);
          }}
        />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-[#14265B]">
              <Headphones className="h-5 w-5 text-[#EF863E]" />
              <span>Tips</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-[#1E293B]">
            <ul className="space-y-3">
              {LEARNING_TIPS.map((tip) => (
                <li key={tip} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                  <span>{tip}</span>
                </li>
              ))}
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                <span>
                  A question about a lesson?{" "}
                  <Link href="/applicant/messages" className="font-bold underline">
                    Write to your teacher
                  </Link>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#C26227]" />
                <span className="min-w-0 break-words">
                  You can also email us:{" "}
                  <a href={`mailto:${brandConfig.email}`} className="font-bold underline">
                    {brandConfig.email}
                  </a>
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-bold text-[#14265B]">My requests</h2>
        {data === null && error ? (
          <ErrorState
            title="Could not load your requests"
            message={error}
            onRetry={() => void reload(true)}
          />
        ) : data === null ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-20 w-full rounded-[12px]" />
            <Skeleton className="h-20 w-full rounded-[12px]" />
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            title="No requests yet"
            description="When you ask for help, your question and our answer show here."
          />
        ) : (
          <MyRequests
            tickets={data}
            openId={openId}
            onOpen={open}
            onChanged={() => reload(true)}
          />
        )}
      </section>
    </div>
  );
}

export default function ApplicantSupportPage() {
  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Support">
        <React.Suspense>
          <SupportContent />
        </React.Suspense>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
