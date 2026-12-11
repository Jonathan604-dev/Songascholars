"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  FileText,
  Sparkles,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  ActivityFeed,
  QuickActions,
  StatCardRow,
  UpcomingList,
} from "@/components/dashboard/DashboardWidgets";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { computeProfileCompleteness } from "@/features/applications/profile-completeness";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge, formatDate } from "@/lib/utils/formatters";

export default function ApplicantDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { opportunities, applications, programs } = state.db;

  const myApplications = React.useMemo(
    () => applications.filter((a) => a.applicantId === user?.id),
    [applications, user?.id]
  );

  const openOpportunities = React.useMemo(
    () =>
      opportunities.filter(
        (o) => o.status === "open" || o.status === "closing_soon"
      ),
    [opportunities]
  );

  const submittedCount = myApplications.filter(
    (a) => a.status === "submitted"
  ).length;
  const underReviewCount = myApplications.filter(
    (a) => a.status === "under_review" || a.status === "information_required"
  ).length;
  const acceptedCount = myApplications.filter(
    (a) => a.status === "accepted" || a.status === "enrolled"
  ).length;

  const latestDraft = myApplications.find((a) => a.status === "draft");
  const infoNeededApp = myApplications.find(
    (a) => a.status === "information_required"
  );

  const age = calculateAge(user?.dateOfBirth);
  const isMinorWithoutConsent =
    age !== null && age >= 15 && age <= 17 && !user?.guardian?.consentGiven;

  const completeness = computeProfileCompleteness(user);

  const activityItems = React.useMemo(() => {
    return myApplications
      .flatMap((app) =>
        app.history.map((h) => ({
          id: h.id,
          title: `${app.reference} · ${h.to.replace(/_/g, " ")}`,
          description:
            h.note ??
            `Status updated from ${h.from.replace(/_/g, " ")} to ${h.to.replace(/_/g, " ")}`,
          timestamp: h.changedAt,
          status: h.to,
        }))
      )
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
      .slice(0, 5);
  }, [myApplications]);

  const upcomingDeadlines = React.useMemo(
    () =>
      [...openOpportunities]
        .sort((a, b) => a.deadline.localeCompare(b.deadline))
        .slice(0, 4)
        .map((opp) => ({
          id: opp.id,
          title: opp.title,
          date: opp.deadline,
          meta:
            programs.find((p) => p.id === opp.programId)?.shortName ??
            opp.category,
          href: `/applicant/applications/new?opportunityId=${opp.id}`,
          status: opp.status,
        })),
    [openOpportunities, programs]
  );

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Applicant Dashboard">
        <div className="space-y-6">
          {/* Welcome + Profile Completeness */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="flex flex-col justify-between gap-6 pt-6 lg:flex-row lg:items-center">
              <div className="space-y-2">
                <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
                  Preparation Before Opportunity
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                  Welcome, {user?.firstName ?? "Applicant"}
                </h2>
                <p className="text-sm text-[#64748B]">
                  Track your Songa applications, complete drafts, and explore
                  upcoming opportunities.
                </p>
              </div>
              <div className="w-full max-w-sm space-y-2 rounded-[12px] bg-[#F5F6FA] p-4">
                <div className="flex items-center justify-between text-xs font-bold text-[#14265B]">
                  <span>Profile completeness</span>
                  <span className="tabular-nums">{completeness.percent}%</span>
                </div>
                <Progress value={completeness.percent} />
                {completeness.missing.length > 0 ? (
                  <p className="text-[11px] text-[#64748B]">
                    Missing: {completeness.missing.join(", ")} ·{" "}
                    <Link
                      href="/applicant/profile"
                      className="font-bold text-[#14265B] underline decoration-[#EF863E]"
                    >
                      Complete profile
                    </Link>
                  </p>
                ) : (
                  <p className="flex items-center gap-1 text-[11px] font-bold text-[#15803D]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Your applicant profile is complete.</span>
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Safeguarding Guardian Consent Reminder */}
          {isMinorWithoutConsent && (
            <div
              role="alert"
              className="flex flex-col justify-between gap-3 rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-4 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
                <div>
                  <p className="text-sm font-bold text-[#14265B]">
                    Guardian consent required (ages 15–17)
                  </p>
                  <p className="text-xs text-[#1E293B]">
                    Please ensure your parent or guardian consent details and
                    consent form are uploaded in your application.
                  </p>
                </div>
              </div>
              <SecondaryButton size="sm" asChild>
                <Link href="/applicant/profile">Review Profile</Link>
              </SecondaryButton>
            </div>
          )}

          {/* Action needed alert */}
          {infoNeededApp && (
            <div
              role="status"
              className="flex flex-col justify-between gap-3 rounded-[12px] border border-[#B45309]/40 bg-[#FEF3C7] p-4 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-bold text-[#B45309]">
                  Information requested on {infoNeededApp.reference}
                </p>
                <p className="text-xs text-[#1E293B]">
                  A coordinator requested additional details before continuing review.
                </p>
              </div>
              <PrimaryButton size="sm" asChild>
                <Link href={`/applicant/applications/${infoNeededApp.id}`}>
                  Respond now
                </Link>
              </PrimaryButton>
            </div>
          )}

          {/* StatCards */}
          <StatCardRow>
            <StatCard
              label="Open Opportunities"
              value={openOpportunities.length}
              trend="Active intakes accepting applications"
              icon={<Briefcase className="h-5 w-5" />}
            />
            <StatCard
              label="Submitted"
              value={submittedCount}
              trend="Awaiting coordinator triage"
              icon={<FileText className="h-5 w-5" />}
            />
            <StatCard
              label="Under Review"
              value={underReviewCount}
              trend="Includes information requests"
              icon={<Clock className="h-5 w-5" />}
            />
            <StatCard
              label="Accepted"
              value={acceptedCount}
              trend="Ready for cohort enrollment"
              trendTone="positive"
              icon={<Sparkles className="h-5 w-5" />}
            />
          </StatCardRow>

          {/* Continue Draft Card */}
          {latestDraft && (
            <Card className="border-l-4 border-l-[#14265B] bg-[#E6EAF4]/45">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg">
                      Continue your draft ({latestDraft.reference})
                    </CardTitle>
                    <StatusBadge status={latestDraft.status} />
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {opportunities.find((o) => o.id === latestDraft.opportunityId)
                      ?.title ?? "Opportunity"}{" "}
                    · Step {latestDraft.currentStep} of 7 · Last saved{" "}
                    {formatDate(latestDraft.updatedAt)}
                  </p>
                </div>
                <PrimaryButton size="sm" asChild>
                  <Link
                    href={`/applicant/applications/new?draftId=${latestDraft.id}`}
                  >
                    Resume Draft
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </PrimaryButton>
              </CardHeader>
            </Card>
          )}

          <QuickActions
            actions={[
              {
                label: "Start New Application",
                href: "/applicant/applications/new",
              },
              {
                label: "Browse Opportunities",
                href: "/applicant/opportunities",
              },
              {
                label: "Upload Documents",
                href: "/applicant/documents",
              },
              {
                label: "Help & Tips",
                href: "/applicant/support",
              },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <UpcomingList
              title="Upcoming Opportunity Deadlines"
              items={upcomingDeadlines}
              emptyText="No open opportunity deadlines right now."
            />
            <ActivityFeed
              title="Recent Application Activity"
              items={activityItems}
              emptyText="Submit an application or save a draft to see timeline updates here."
            />
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
