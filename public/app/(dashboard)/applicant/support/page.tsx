"use client";

import * as React from "react";
import { CheckCircle2, Mail } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { brandConfig } from "@/lib/config/brand.config";
import { contentService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

const APPLICATION_TIPS = [
  "Read the opportunity eligibility and requirements carefully before starting.",
  "Write clear, honest 150–500 word motivation responses reflecting Songa's Preparation Before Opportunity philosophy.",
  "If you are aged 15–17, prepare parent/guardian contact details and a signed guardian consent document.",
  "Use 'Save draft' anytime—your progress also autosaves every 10 seconds in this demo.",
];

export default function ApplicantSupportPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const faq = state.db.publicContent.faq;

  const [subject, setSubject] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.error("Please enter a subject and message.");
      return;
    }
    setSubmitting(true);
    try {
      await contentService.submitContactMessage({
        name: user ? `${user.firstName} ${user.lastName}` : "Demo Applicant",
        email: user?.email ?? "applicant@demo.songa.test",
        topic: "Programs",
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject("");
      setMessage("");
      toast.success(
        `Support enquiry saved in demo store (no email sent). Direct email: ${brandConfig.email}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Help & Support">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Application Tips</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5 text-sm text-[#1E293B]">
                  {APPLICATION_TIPS.map((tip) => (
                    <li key={tip} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Frequently Asked Questions</CardTitle>
              </CardHeader>
              <CardContent>
                <Accordion type="single" collapsible>
                  {faq.slice(0, 6).map((item) => (
                    <AccordionItem key={item.id} value={item.id}>
                      <AccordionTrigger className="text-sm">
                        {item.question}
                      </AccordionTrigger>
                      <AccordionContent>{item.answer}</AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </CardContent>
            </Card>
          </div>

          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Contact Support (Simulated)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-[10px] bg-[#FDEEE3] p-3 text-xs text-[#14265B]">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#D9702A]" />
                <span>
                  Demo messages are saved locally and do not send email. For real
                  assistance, write to <strong>{brandConfig.email}</strong>.
                </span>
              </div>
              <form onSubmit={handleSubmit} className="space-y-4">
                <FormField id="sup-subj" label="Subject" required>
                  <Input
                    id="sup-subj"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Question about Bootcamp dates"
                  />
                </FormField>
                <FormField id="sup-msg" label="Message" required>
                  <Textarea
                    id="sup-msg"
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe how we can help..."
                  />
                </FormField>
                <PrimaryButton type="submit" loading={submitting}>
                  Send Support Message (Demo)
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
