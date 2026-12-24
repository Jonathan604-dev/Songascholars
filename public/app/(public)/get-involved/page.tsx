"use client";

import * as React from "react";
import Link from "next/link";
import {
  Handshake,
  Heart,
  Mail,
  ShoppingBag,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/PageHeader";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { brandConfig } from "@/lib/config/brand.config";
import { contentService } from "@/lib/services";
import type { ContactMessage } from "@/types";

export default function GetInvolvedPage() {
  const [activeTopic, setActiveTopic] = React.useState<
    ContactMessage["topic"] | null
  >(null);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic || !name.trim() || !email.includes("@") || !message.trim()) {
      toast.error("Please fill in your name, email, and message.");
      return;
    }
    setSubmitting(true);
    try {
      await contentService.submitContactMessage({
        name,
        email,
        topic: activeTopic,
        subject: `${activeTopic} interest from ${name}`,
        message,
      });
      toast.success(
        `Thank you! Your enquiry has been submitted to Songa Scholars Foundation.`
      );
      setName("");
      setEmail("");
      setMessage("");
      setActiveTopic(null);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not send this. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-10 px-4 sm:px-6">
        <PageHeader
          title="Get Involved"
          description="Support young Africans aged 15–35 as they prepare for lives of purpose, service, and impact."
        />

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Volunteer */}
          <Card className="flex flex-col justify-between border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <Users className="mb-2 h-6 w-6 text-[#D9702A]" />
              <CardTitle>Volunteer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#64748B]">
              <p>
                Support Songa sessions, event logistics, and community outreach
                in Kigali.
              </p>
              <PrimaryButton
                size="sm"
                onClick={() => setActiveTopic("Volunteering")}
              >
                Express interest
              </PrimaryButton>
            </CardContent>
          </Card>

          {/* Become a Mentor */}
          <Card className="flex flex-col justify-between border-t-4 border-t-[#14265B]">
            <CardHeader>
              <UserCheck className="mb-2 h-6 w-6 text-[#14265B]" />
              <CardTitle>Become a Mentor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#64748B]">
              <p>
                Walk alongside Songa Leadership Academy or Tech Sisters learners
                with practical guidance.
              </p>
              <SecondaryButton size="sm" asChild>
                <Link href="/opportunities/volunteer-mentor-leadership-academy">
                  View Mentor Opportunity
                </Link>
              </SecondaryButton>
            </CardContent>
          </Card>

          {/* Partner with Songa */}
          <Card
            id="partner"
            className="flex flex-col justify-between border-t-4 border-t-[#EF863E]"
          >
            <CardHeader>
              <Handshake className="mb-2 h-6 w-6 text-[#D9702A]" />
              <CardTitle>Partner with Songa</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#64748B]">
              <p>
                Collaborate with us on secondary school Career Compass visits,
                training spaces, or youth opportunities.
              </p>
              <PrimaryButton
                size="sm"
                onClick={() => setActiveTopic("Partnership")}
              >
                Send Partnership Enquiry
              </PrimaryButton>
            </CardContent>
          </Card>

          {/* Support our work */}
          <Card className="flex flex-col justify-between border-t-4 border-t-[#14265B]">
            <CardHeader>
              <Heart className="mb-2 h-6 w-6 text-[#14265B]" />
              <CardTitle>Support Our Work</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#1E293B]">
              <p className="rounded-[8px] bg-[#FDEEE3] p-3 text-xs font-bold text-[#14265B]">
                Online giving is coming soon. To support Songa today, email{" "}
                {brandConfig.email}.
              </p>
              <SecondaryButton size="sm" asChild>
                <a href={`mailto:${brandConfig.email}`}>
                  <Mail className="h-4 w-4" />
                  <span>Email Songa</span>
                </a>
              </SecondaryButton>
            </CardContent>
          </Card>

          {/* Buy a scrunchie */}
          <Card className="flex flex-col justify-between border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <ShoppingBag className="mb-2 h-6 w-6 text-[#D9702A]" />
              <CardTitle>Buy a Scrunchie</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#64748B]">
              <p>
                Support the Girls&apos; Scrunchies Business, a social enterprise
                supporting Songa&apos;s financial sustainability.
              </p>
              <PrimaryButton size="sm" asChild>
                <Link href="/shop">Browse Scrunchies Shop</Link>
              </PrimaryButton>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog
        open={Boolean(activeTopic)}
        onOpenChange={(open) => !open && setActiveTopic(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{activeTopic} Enquiry</DialogTitle>
            <DialogDescription>
              Submit your details below and our team will respond directly. You
              can also email us anytime at {brandConfig.email}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickSubmit} className="space-y-4">
            <FormField id="inv-name" label="Your name" required>
              <Input
                id="inv-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </FormField>
            <FormField id="inv-email" label="Your email" required>
              <Input
                id="inv-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>
            <FormField id="inv-msg" label="How would you like to get involved?" required>
              <Textarea
                id="inv-msg"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => setActiveTopic(null)}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" size="sm" loading={submitting}>
                Submit Enquiry
              </PrimaryButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
