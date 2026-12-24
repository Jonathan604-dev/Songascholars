"use client";

import * as React from "react";
import Link from "next/link";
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
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate } from "@/lib/utils/formatters";
import { opportunitiesService } from "@/lib/services";
import type { Article, Event, Opportunity, Program } from "@/types";

export function ProgramOriginBadge({ program }: { program?: Program }) {
  if (!program) return null;
  const isGirls = program.slug === "girls-initiative";
  return (
    <Badge
      className={
        isGirls
          ? "border border-[#EF863E] bg-[#FDEEE3] text-[#14265B]"
          : "bg-[#14265B] text-white"
      }
    >
      {program.name}
    </Badge>
  );
}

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
    <Card className="flex h-full flex-col justify-between overflow-hidden transition-shadow hover:shadow-md">
      <Link
        href={`/opportunities/${opportunity.slug}`}
        className="block focus:outline-none"
      >
        <CoverFlyerBanner
          src={opportunity.coverImage}
          alt={opportunity.title}
          size="card"
        />
      </Link>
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
        <ProgramOriginBadge program={program} />
      </CardHeader>

      <CardContent className="space-y-3 text-sm text-[#1E293B]">
        <p className="line-clamp-3 text-[#64748B]">{opportunity.summary}</p>
        <div className="space-y-1.5 text-xs text-[#64748B]">
          <p className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-[#EF863E]" aria-hidden="true" />
            <span>
              {opportunity.location} ·{" "}
              {(opportunity.mode || "online").replace(/_/g, " ")}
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
        <SecondaryButton size="sm" asChild className="flex-1">
          <Link href={`/opportunities/${opportunity.slug}`}>
            View details
          </Link>
        </SecondaryButton>
        {is2027 && (
          <PrimaryButton
            type="button"
            size="sm"
            onClick={() => onNotifyClick?.(opportunity)}
            className="flex-1"
          >
            Notify me (2027)
          </PrimaryButton>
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
    <Card className="flex h-full flex-col justify-between overflow-hidden transition-shadow hover:shadow-md">
      <Link
        href={`/events/${event.slug}`}
        className="block focus:outline-none"
      >
        <CoverFlyerBanner
          src={event.coverImage}
          alt={event.title}
          size="card"
          topRightSlot={
            <div className="flex h-12 w-12 flex-col items-center justify-center rounded-[10px] bg-[#14265B]/95 text-white shadow-xs">
              <span className="text-[10px] font-bold tracking-wider text-[#EF863E] uppercase">
                {monthLabel}
              </span>
              <span className="font-serif text-base font-bold leading-none">
                {dayLabel}
              </span>
            </div>
          }
        />
      </Link>
      <CardHeader className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="orange">{event.category}</Badge>
          {event.isDemo && <Badge variant="outline">Sample</Badge>}
          <StatusBadge status={event.status} />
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
      <Link href={`/news/${article.slug}`} className="block focus:outline-none">
        <CoverFlyerBanner
          src={article.coverImage}
          alt={article.title}
          size="card"
        />
      </Link>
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
        "You are on the list for the 2027 launch."
      );
      setEmail("");
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not save this. Please try again."
      );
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
            simulate registering interest here (no real emails are sent).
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
