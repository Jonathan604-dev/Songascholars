"use client";

import * as React from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  List,
  MapPin,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { CalendarView } from "@/components/shared/CalendarView";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";

export default function ApplicantSessionsPage() {
  const { data, loading } = useStudentWorkspace();
  const [view, setView] = React.useState<"list" | "calendar">("list");
  const [cohortFilter, setCohortFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [search, setSearch] = React.useState("");

  const sessions = data?.sessions ?? [];
  const courses = data?.enrolledCourses ?? [];

  const stats = React.useMemo(() => {
    return {
      total: sessions.length,
      upcoming: sessions.filter(
        (s) => s.status === "scheduled" || s.status === "rescheduled"
      ).length,
      completed: sessions.filter((s) => s.status === "completed").length,
      cancelled: sessions.filter((s) => s.status === "cancelled").length,
    };
  }, [sessions]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions
      .filter((s) => (cohortFilter === "all" ? true : s.cohortId === cohortFilter))
      .filter((s) => (statusFilter === "all" ? true : s.status === statusFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.cohortName.toLowerCase().includes(q) ||
          s.location.toLowerCase().includes(q) ||
          s.trainerName.toLowerCase().includes(q)
        );
      });
  }, [sessions, cohortFilter, statusFilter, search]);

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Live Sessions">
        {loading && !data ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="space-y-2 p-4">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-8 w-14" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <Skeleton className="h-56 w-full rounded-[12px]" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* 4 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Sessions
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {stats.total}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Upcoming
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#1D4ED8]">
                      {stats.upcoming}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <CalendarClock className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Completed
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats.completed}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
              <Card className="border-t-4 border-t-[#B91C1C]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Cancelled
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#B91C1C]">
                      {stats.cancelled}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FEF2F2] text-[#B91C1C]">
                    <XCircle className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Filters & View Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-white p-0.5">
                  <Button
                    type="button"
                    variant={view === "list" ? "primaryDark" : "ghost"}
                    size="sm"
                    onClick={() => setView("list")}
                  >
                    <List className="h-4 w-4" />
                    <span>List</span>
                  </Button>
                  <Button
                    type="button"
                    variant={view === "calendar" ? "primaryDark" : "ghost"}
                    size="sm"
                    onClick={() => setView("calendar")}
                  >
                    <CalendarDays className="h-4 w-4" />
                    <span>Calendar</span>
                  </Button>
                </div>

                <Select value={cohortFilter} onValueChange={setCohortFilter}>
                  <SelectTrigger className="w-[200px] bg-white">
                    <SelectValue placeholder="All courses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All courses</SelectItem>
                    {courses.map((c) => (
                      <SelectItem key={c.cohortId} value={c.cohortId}>
                        {c.cohortName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[155px] bg-white">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="rescheduled">Rescheduled</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search sessions..."
                  className="bg-white pl-9"
                />
              </div>
            </div>

            {filtered.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-[#64748B]">
                  No training sessions found for your enrolled courses.
                </CardContent>
              </Card>
            ) : view === "calendar" ? (
              <CalendarView
                items={filtered.map((s) => ({
                  id: s.id,
                  title: s.title,
                  date: s.date,
                  timeLabel: s.startTime,
                }))}
              />
            ) : (
              <div className="space-y-3">
                {filtered.map((s) => (
                  <Card key={s.id}>
                    <CardContent className="flex flex-col justify-between gap-3 pt-5 sm:flex-row sm:items-center">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={s.status} />
                          <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#14265B]">
                            {s.cohortName}
                          </span>
                        </div>
                        <p className="font-serif text-base font-bold text-[#14265B]">
                          {s.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {formatDate(s.date)} · {s.startTime}–{s.endTime}
                          </span>
                          {s.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {s.location}
                            </span>
                          )}
                          {s.trainerName && (
                            <span className="inline-flex items-center gap-1">
                              <UserCheck className="h-3.5 w-3.5" />
                              {s.trainerName}
                            </span>
                          )}
                        </div>
                      </div>
                      {s.meetingLink && s.status !== "cancelled" && (
                        <PrimaryButton size="sm" asChild>
                          <a
                            href={s.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink className="h-4 w-4" />
                            <span>Join Meeting</span>
                          </a>
                        </PrimaryButton>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
