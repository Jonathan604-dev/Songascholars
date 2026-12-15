"use client";

import * as React from "react";
import { CheckCircle2, Headphones, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { liveLearningApi } from "@/lib/api/live-services";
import { brandConfig } from "@/lib/config/brand.config";

const LEARNING_TIPS = [
  "Complete each lesson and click Mark Complete to keep your course progress up to date.",
  "Check Live Sessions regularly for upcoming class schedules and meeting links.",
  "Submit assignments before the due date so your mentor can provide timely feedback.",
  "Reach out to your assigned mentor anytime from the Messages tab for course guidance.",
];

export default function ApplicantSupportPage() {
  const [subject, setSubject] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3) {
      toast.error("Subject must be at least 3 characters.");
      return;
    }
    if (message.trim().length < 10) {
      toast.error("Please provide at least 10 characters describing how we can help.");
      return;
    }
    setSubmitting(true);
    try {
      await liveLearningApi.createSupportTicket({
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject("");
      setMessage("");
      toast.success(
        "Support ticket submitted! Our Songa Scholars team will review and respond."
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit support ticket."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Support">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="h-fit border-t-4 border-t-[#14265B]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-[#14265B]">
                <Headphones className="h-5 w-5 text-[#EF863E]" />
                <span>E-Learning Help &amp; Tips</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-3 text-sm text-[#1E293B]">
                {LEARNING_TIPS.map((tip) => (
                  <li key={tip} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-start gap-2.5 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-xs text-[#14265B]">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#C26227]" />
                <span>
                  Direct support email: <strong>{brandConfig.email}</strong>
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="h-fit border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <CardTitle className="text-lg text-[#14265B]">
                Submit a Support Request
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <FormField id="sup-subj" label="Subject" required>
                  <Input
                    id="sup-subj"
                    placeholder="e.g. Trouble accessing Module 2 video"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </FormField>
                <FormField id="sup-msg" label="How can we help?" required>
                  <Textarea
                    id="sup-msg"
                    rows={5}
                    placeholder="Describe your issue or question in detail..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </FormField>
                <PrimaryButton type="submit" size="sm" loading={submitting}>
                  <Send className="h-4 w-4" />
                  <span>Send Support Request</span>
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
