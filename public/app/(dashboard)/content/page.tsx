"use client";

import * as React from "react";
import { Briefcase, CalendarDays, Newspaper, Quote } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  QuickActions,
  StatCardRow,
  UpcomingList,
} from "@/components/dashboard/DashboardWidgets";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function ContentDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { articles, events, opportunities, testimonials, contactMessages } =
    state.db;

  const publishedArticles = articles.filter(
    (a) => a.status === "published"
  ).length;
  const draftArticles = articles.filter((a) => a.status === "draft").length;
  const upcomingEvents = events.filter((e) => e.status === "upcoming").length;
  const openOpps = opportunities.filter(
    (o) => o.status === "open" || o.status === "closing_soon"
  ).length;
  const pendingTestimonials = testimonials.filter(
    (t) => t.status === "pending" || !t.verified
  ).length;
  const newMessages = contactMessages.filter((m) => m.status === "new").length;

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell
        role="content_editor"
        pageTitle="Content Editor & Communications Dashboard"
      >
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <CardTitle>
                Welcome, {user ? `${user.firstName} ${user.lastName}` : "Editor"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              Edits saved here update the public website immediately in this
              browser demo. All statements of mission, vision, and values remain
              governed by leadership approval.
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Articles"
              value={publishedArticles}
              trend={`${draftArticles} draft(s) in progress`}
              icon={<Newspaper className="h-5 w-5" />}
            />
            <StatCard
              label="Upcoming Events"
              value={upcomingEvents}
              trend={`${events.length} total sample events`}
              icon={<CalendarDays className="h-5 w-5" />}
            />
            <StatCard
              label="Active Opportunities"
              value={openOpps}
              trend={`${opportunities.length} total listings`}
              icon={<Briefcase className="h-5 w-5" />}
            />
            <StatCard
              label="Pending Testimonials"
              value={pendingTestimonials}
              trend={`${newMessages} new contact message(s)`}
              icon={<Quote className="h-5 w-5" />}
            />
          </StatCardRow>

          <QuickActions
            actions={[
              { label: "Edit Website Pages", href: "/content/pages" },
              { label: "Write Article", href: "/content/articles" },
              { label: "Review Testimonials", href: "/content/testimonials" },
              { label: "Contact Inbox", href: "/content/messages" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <UpcomingList
              title="Recent Contact Messages"
              items={contactMessages.slice(0, 5).map((m) => ({
                id: m.id,
                title: `${m.subject} (${m.name})`,
                date: m.createdAt,
                meta: m.topic,
                href: "/content/messages",
                status: m.status,
              }))}
              emptyText="No contact messages yet."
            />

            <UpcomingList
              title="Content Pending Review"
              items={[
                ...testimonials
                  .filter((t) => !t.verified)
                  .slice(0, 3)
                  .map((t) => ({
                    id: t.id,
                    title: `Testimonial: ${t.personName}`,
                    date: new Date().toISOString(),
                    meta: t.consentRecorded
                      ? "Needs verification"
                      : "Needs consent & verification",
                    href: "/content/testimonials",
                    status: t.status,
                  })),
                ...articles
                  .filter((a) => a.status === "draft")
                  .slice(0, 2)
                  .map((a) => ({
                    id: a.id,
                    title: `Draft: ${a.title}`,
                    date: a.publishAt ?? new Date().toISOString(),
                    meta: a.category,
                    href: "/content/articles",
                    status: a.status,
                  })),
              ]}
              emptyText="No pending content reviews."
            />
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
