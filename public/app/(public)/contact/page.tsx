"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ExternalLink, Mail, MapPin } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/PageHeader";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import {
  InstagramLogo,
  LinkedInLogo,
} from "@/components/shared/SocialBrandIcons";
import { FormField } from "@/components/forms/FormField";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { brandConfig } from "@/lib/config/brand.config";
import { contentService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import { contactSchema } from "@/lib/validations";
import type { ContactMessage } from "@/types";

const TOPICS: ContactMessage["topic"][] = [
  "General",
  "Programs",
  "Partnership",
  "Volunteering",
  "Media",
  "Stories",
  "Scrunchies Order",
];

function ContactPageContent() {
  const searchParams = useSearchParams();
  const faq = useDemoStore((s) => s.db.publicContent.faq);

  const initialTopicParam = searchParams.get("topic");
  const resolvedInitialTopic: ContactMessage["topic"] = TOPICS.includes(
    initialTopicParam as ContactMessage["topic"]
  )
    ? (initialTopicParam as ContactMessage["topic"])
    : "General";

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [topic, setTopic] = React.useState<ContactMessage["topic"]>(
    resolvedInitialTopic
  );
  const [subject, setSubject] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const parsed = contactSchema.safeParse({
      name,
      email,
      phone: phone || undefined,
      topic,
      subject,
      message,
      consent,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        next[String(issue.path[0] ?? "form")] = issue.message;
      });
      setErrors(next);
      return;
    }

    setSubmitting(true);
    try {
      await contentService.submitContactMessage(parsed.data);
      setSubmitted(true);
      setName("");
      setEmail("");
      setPhone("");
      setSubject("");
      setMessage("");
      setConsent(false);
      toast.success(
        `Message saved in this demo (no email was delivered). For urgent enquiries, email ${brandConfig.email}.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-12 px-4 sm:px-6">
      <PageHeader
        title="Contact Us"
        description="Reach out to Songa Scholars Foundation about programs, school Career Compass sessions, mentorship, partnerships, or scrunchies orders."
      />

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Send a Message</CardTitle>
          </CardHeader>
          <CardContent>
            {submitted ? (
              <div className="space-y-3 rounded-[12px] bg-[#DCFCE7] p-5 text-sm text-[#15803D]">
                <p className="font-bold">
                  Message saved in this demo (simulated – no email was sent).
                </p>
                <p className="text-[#1E293B]">
                  In production, messages reach Songa&apos;s communications
                  inbox. To contact Songa directly today, please email{" "}
                  <a
                    href={`mailto:${brandConfig.email}`}
                    className="font-bold underline"
                  >
                    {brandConfig.email}
                  </a>
                  .
                </p>
                <PrimaryButton size="sm" onClick={() => setSubmitted(false)}>
                  Send another message
                </PrimaryButton>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="rounded-[8px] bg-[#FDEEE3] p-3 text-xs text-[#14265B]">
                  <strong>Demo notice:</strong> This form stores your message in
                  the browser demo store and does not send emails. Reach Songa
                  directly at{" "}
                  <a
                    href={`mailto:${brandConfig.email}`}
                    className="font-bold underline"
                  >
                    {brandConfig.email}
                  </a>
                  .
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="c-name" label="Full name" required error={errors.name}>
                    <Input
                      id="c-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                    />
                  </FormField>
                  <FormField id="c-email" label="Email address" required error={errors.email}>
                    <Input
                      id="c-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="c-phone" label="Phone (optional)">
                    <Input
                      id="c-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+250 7XX XXX XXX"
                    />
                  </FormField>
                  <FormField id="c-topic" label="Topic" required>
                    <Select
                      value={topic}
                      onValueChange={(v) =>
                        setTopic(v as ContactMessage["topic"])
                      }
                    >
                      <SelectTrigger id="c-topic">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TOPICS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField id="c-subject" label="Subject" required error={errors.subject}>
                  <Input
                    id="c-subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary of your enquiry"
                  />
                </FormField>

                <FormField id="c-message" label="Message" required error={errors.message}>
                  <Textarea
                    id="c-message"
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write your message here..."
                  />
                </FormField>

                <div className="space-y-1">
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="c-consent"
                      checked={consent}
                      onCheckedChange={(v) => setConsent(Boolean(v))}
                      className="mt-0.5"
                    />
                    <label
                      htmlFor="c-consent"
                      className="text-xs text-[#1E293B] cursor-pointer"
                    >
                      I understand this demonstration stores my message locally
                      in the browser and does not deliver live email.
                    </label>
                  </div>
                  {errors.consent && (
                    <p className="text-xs font-bold text-[#B91C1C]">
                      {errors.consent}
                    </p>
                  )}
                </div>

                <PrimaryButton type="submit" loading={submitting}>
                  Submit Message (Simulated)
                </PrimaryButton>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Contact details & Socials */}
        <div className="space-y-6">
          <Card className="bg-[#14265B] text-white">
            <CardHeader>
              <CardTitle className="text-white">Direct Contact</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-white/90">
              <p className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-[#EF863E]" />
                <a
                  href={`mailto:${brandConfig.email}`}
                  className="underline decoration-[#EF863E] underline-offset-4"
                >
                  {brandConfig.email}
                </a>
              </p>
              <p className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 text-[#EF863E]" />
                <span>{brandConfig.location}</span>
              </p>
              <a
                href="https://www.openstreetmap.org/?mlat=-1.9441&mlon=30.0619#map=13/-1.9441/30.0619"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FDEEE3] underline underline-offset-4"
              >
                <span>View Kigali on OpenStreetMap</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Official Accounts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <TooltipProvider delayDuration={150}>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#D9702A] uppercase">
                    <LinkedInLogo className="h-4 w-4" />
                    <span>LinkedIn</span>
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {brandConfig.socials.linkedin.map((acc) => (
                      <li key={acc.label}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <a
                              href={acc.url}
                              onClick={(e) => {
                                if (acc.comingSoon) e.preventDefault();
                              }}
                              className="inline-flex items-center gap-2 text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
                            >
                              <LinkedInLogo className="h-3.5 w-3.5" />
                              <span>{acc.label}</span>
                            </a>
                          </TooltipTrigger>
                          <TooltipContent>Link coming soon</TooltipContent>
                        </Tooltip>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#D9702A] uppercase">
                    <InstagramLogo className="h-4 w-4" />
                    <span>Instagram</span>
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {brandConfig.socials.instagram.map((acc) => (
                      <li key={acc.label}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <a
                              href={acc.url}
                              onClick={(e) => {
                                if (acc.comingSoon) e.preventDefault();
                              }}
                              className="inline-flex items-center gap-2 text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
                            >
                              <InstagramLogo className="h-3.5 w-3.5" />
                              <span>{acc.label}</span>
                            </a>
                          </TooltipTrigger>
                          <TooltipContent>Link coming soon</TooltipContent>
                        </Tooltip>
                      </li>
                    ))}
                  </ul>
                </div>
              </TooltipProvider>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* FAQ Accordion */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#14265B]">
          Frequently Asked Questions
        </h2>
        <Accordion
          type="single"
          collapsible
          className="rounded-[12px] border border-[#E5E7EB] bg-white px-6"
        >
          {faq.slice(0, 6).map((item) => (
            <AccordionItem key={item.id} value={item.id}>
              <AccordionTrigger>{item.question}</AccordionTrigger>
              <AccordionContent>{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </div>
  );
}

export default function ContactPage() {
  return (
    <main id="main-content" className="py-12">
      <React.Suspense
        fallback={
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 text-sm text-[#64748B]">
            Loading contact form...
          </div>
        }
      >
        <ContactPageContent />
      </React.Suspense>
    </main>
  );
}
