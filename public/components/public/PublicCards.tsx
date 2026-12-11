"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  AlertTriangle,
  Calendar,
  Clock,
  MapPin,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate } from "@/lib/utils/formatters";
import { opportunitiesService } from "@/lib/services";
import type { Article, Event, Opportunity, Program } from "@/types";

export function OpportunityCard({
  opportunity,
  program,
  onNotifyClick,
}: {
  opportunity: Opportunity;
  program?: Program;
  onNotifyClick?: (opp: Opportunity) => void;
}) {
  const is2027 = opportunity.status === "coming_soon";
  const daysLeft = differenceInCalendarDays(
    parseISO(opportunity.deadline),
    new Date()
  );

  return (
    <Card className="flex h-full flex-col justify-between transition-shadow hover:shadow-md">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {opportunity.isDemo && <Badge variant="outline">Sample</Badge>}
            <StatusBadge status={opportunity.status} />
          </div>
          <span className="text-xs font-bold text-[#64748B]">
            {opportunity.category}
          </span>
        </div>
        <CardTitle className="text-xl leading-snug">
          <Link
            href={`/opportunities/${opportunity.slug}`}
            className="hover:underline decoration-[#EF863E] underline-offset-4"
          >
            {opportunity.title}
          </Link>
        </CardTitle>
        {program && (
          <p className="text-xs font-bold text-[#D9702A] uppercase tracking-wider">
            {program.name}
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-3 text-sm text-[#1E293B]">
        <p className="line-clamp-3 text-[#64748B]">{opportunity.summary}</p>
        <div className="space-y-1.5 text-xs text-[#64748B]">
          <p className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-[#EF863E]" aria-hidden="true" />
            <span>
              {opportunity.location} ·{" "}
              {opportunity.mode.replace(/_/g, " ")}
            </span>
          </p>
          {!is2027 && (
            <p className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-[#EF863E]" aria-hidden="true" />
              <span>
                Deadline: {formatDate(opportunity.deadline)}
                {daysLeft >= 0 && daysLeft <= 14
                  ? ` (Closes in ${daysLeft} day${daysLeft === 1 ? "" : "s"})`
                  : ""}
              </span>
            </p>
          )}
        </div>
      </CardContent>

      <CardFooter className="gap-2 pt-2">
        {is2027 ? (
          <PrimaryButton
            type="button"
            size="sm"
            onClick={() => onNotifyClick?.(opportunity)}
            className="w-full"
          >
            Notify me (2027)
          </PrimaryButton>
        ) : (
          <SecondaryButton size="sm" asChild className="w-full">
            <Link href={`/opportunities/${opportunity.slug}`}>
              View details
            </Link>
          </SecondaryButton>
        )}
      </CardFooter>
    </Card>
  );
}

export function EventCard({ event }: { event: Event }) {
  const parsedDate = parseISO(event.date);
  const monthLabel = parsedDate.toLocaleDateString("en-US", { month: "short" });
  const dayLabel = parsedDate.getDate();

  return (
    <Card className="flex h-full flex-col justify-between transition-shadow hover:shadow-md">
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[10px] bg-[#14265B] text-white">
            <span className="text-[10px] font-bold tracking-wider text-[#EF863E] uppercase">
              {monthLabel}
            </span>
            <span className="font-serif text-lg font-bold leading-none">
              {dayLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {event.isDemo && <Badge variant="outline">Sample</Badge>}
            <StatusBadge status={event.status} />
          </div>
        </div>
        <CardTitle className="text-lg">
          <Link
            href={`/events/${event.slug}`}
            className="hover:underline decoration-[#EF863E] underline-offset-4"
          >
            {event.title}
          </Link>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-2 text-xs text-[#64748B]">
        <p className="line-clamp-2 text-sm">{event.description}</p>
        <p className="flex items-center gap-2 pt-1">
          <Calendar className="h-3.5 w-3.5 text-[#EF863E]" aria-hidden="true" />
          <span>
            {formatDate(event.date)} · {event.startTime}–{event.endTime} (Kigali)
          </span>
        </p>
        <p className="flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 text-[#EF863E]" aria-hidden="true" />
          <span>
            {event.location} · {event.mode === "online" ? "Online" : "In person"}
          </span>
        </p>
      </CardContent>

      <CardFooter>
        <SecondaryButton size="sm" asChild className="w-full">
          <Link href={`/events/${event.slug}`}>
            {event.status === "upcoming" ? "View & Register" : "View Event"}
          </Link>
        </SecondaryButton>
      </CardFooter>
    </Card>
  );
}

export function ArticleCard({ article }: { article: Article }) {
  return (
    <Card className="flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative h-44 w-full bg-[#14265B]">
        <Image
          src={article.coverImage || "/images/placeholder-program.svg"}
          alt={article.title}
          fill
          className="object-cover"
        />
        <span className="absolute bottom-2 left-2 rounded bg-[#0E1B42]/85 px-2 py-0.5 text-[10px] font-bold text-[#FDEEE3]">
          Stock – replace with Songa photo
        </span>
      </div>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="orange">{article.category}</Badge>
          {article.isDemo && <Badge variant="outline">Sample</Badge>}
        </div>
        <CardTitle className="text-lg">
          <Link
            href={`/news/${article.slug}`}
            className="hover:underline decoration-[#EF863E] underline-offset-4"
          >
            {article.title}
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 text-sm text-[#64748B]">
        <p className="line-clamp-3">{article.excerpt}</p>
      </CardContent>
      <CardFooter className="justify-between text-xs text-[#64748B]">
        <span>{article.publishAt ? formatDate(article.publishAt) : "Recent"}</span>
        <Link
          href={`/news/${article.slug}`}
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          Read more
        </Link>
      </CardFooter>
    </Card>
  );
}

export function NotifyMeDialog({
  opportunity,
  open,
  onOpenChange,
}: {
  opportunity: Opportunity | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [email, setEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opportunity || !email.trim().includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    setSubmitting(true);
    try {
      await opportunitiesService.registerNotifyMe(opportunity.id, email);
      toast.success(
        "Saved in demo notification list for 2027 launch (simulated – no email sent)."
      );
      setEmail("");
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#EF863E]" />
            <span>Planned for 2027 – Notify Me</span>
          </DialogTitle>
          <DialogDescription>
            {opportunity?.title} is planned for 2027. Leave your email below to
            simulate registering interest in this demo (no real emails are sent).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-label="Email address for 2027 notification"
          />
          <div className="flex justify-end gap-2">
            <SecondaryButton
              type="button"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" loading={submitting}>
              Notify me
            </PrimaryButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LegalTemplateBanner({
  extraNote,
}: {
  extraNote?: string;
}) {
  return (
    <div
      role="note"
      className="mb-6 flex items-start gap-3 rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-4 text-sm text-[#14265B]"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D9702A]" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-bold">
          Template text – review with Songa leadership and legal counsel before launch.
        </p>
        {extraNote && <p className="text-xs font-medium">{extraNote}</p>}
      </div>
    </div>
  );
}
