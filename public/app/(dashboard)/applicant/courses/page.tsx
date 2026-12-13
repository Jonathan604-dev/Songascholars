"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Layers,
  MapPin,
  Radio,
  RefreshCw,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  livePublicApi,
  type PublicCourseItem,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

function getCompletedLessonIds(userId: string, courseId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      `songa-course-progress:${userId}:${courseId}`
    );
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function ApplicantCoursesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [courses, setCourses] = React.useState<PublicCourseItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [programFilter, setProgramFilter] = React.useState<string>("all");

  const loadCourses = React.useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await livePublicApi.getOpportunities("?pageSize=50");
      setCourses(Array.isArray(res?.items) ? res.items : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void loadCourses(false);
    const socket = connectRealtimeSocket();
    setRealtimeConnected(socket.connected);

    const onConnect = () => setRealtimeConnected(true);
    const onDisconnect = () => setRealtimeConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((ev) => {
      if (ev.entity === "opportunities" || ev.entity === "programs") {
        void loadCourses(true);
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [loadCourses]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (programFilter !== "all" && c.program_slug !== programFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.program_name.toLowerCase().includes(q)
      );
    });
  }, [courses, search, programFilter]);

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Study Courses Online">
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    Available Online Courses
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      realtimeConnected
                        ? "bg-[#DCFCE7] text-[#15803D]"
                        : "bg-[#FEF3C7] text-[#B45309]"
                    }`}
                  >
                    <Radio className="h-3 w-3" />
                    {realtimeConnected ? "Live Updates" : "Reconnecting"}
                  </span>
                </div>
                <p className="text-xs text-[#64748B]">
                  Choose any course posted by Songa Girls&apos; Initiative or
                  Songa Leadership Academy to study online at your own pace.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={refreshing}
                onClick={() => void loadCourses(false)}
              >
                <RefreshCw
                  className={`mr-1.5 h-3.5 w-3.5 ${
                    refreshing ? "animate-spin" : ""
                  }`}
                />
                Refresh
              </Button>
            </CardContent>
          </Card>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses..."
              className="max-w-sm bg-white"
            />
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: "all", label: "All Programs" },
                { key: "girls-initiative", label: "Girls' Initiative" },
                { key: "leadership-academy", label: "Leadership Academy" },
              ].map((tab) => (
                <Button
                  key={tab.key}
                  type="button"
                  size="sm"
                  variant={programFilter === tab.key ? "default" : "outline"}
                  className={
                    programFilter === tab.key
                      ? "bg-[#14265B] text-white hover:bg-[#0E1B42]"
                      : ""
                  }
                  onClick={() => setProgramFilter(tab.key)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Card key={idx} className="overflow-hidden">
                  <Skeleton className="h-44 w-full rounded-none" />
                  <CardContent className="p-5 space-y-3">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-9 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-2">
                <BookOpen className="mx-auto h-10 w-10 text-[#EF863E]" />
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  No courses available right now
                </h3>
                <p className="text-sm text-[#64748B]">
                  New courses posted by Songa program admins will appear here
                  automatically in real time.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((course) => {
                const lessonList = Array.isArray(course.lessons)
                  ? course.lessons
                  : [];
                const completedIds = user
                  ? getCompletedLessonIds(user.id, course.id)
                  : [];
                const progressPct =
                  lessonList.length > 0
                    ? Math.round((completedIds.length / lessonList.length) * 100)
                    : 0;

                return (
                  <Card
                    key={course.id}
                    className="flex flex-col overflow-hidden border border-[#E2E8F0] bg-white"
                  >
                    <CoverFlyerBanner
                      src={course.cover_image_url}
                      alt={course.title}
                      size="card"
                      topLeftSlot={
                        <span className="rounded-full bg-[#14265B] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          {course.category}
                        </span>
                      }
                    />
                    <CardHeader className="pb-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="text-[11px]">
                          {course.program_name}
                        </Badge>
                        <StatusBadge status={course.status} />
                      </div>
                      <CardTitle className="text-base leading-snug text-[#14265B]">
                        {course.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-3 text-xs text-[#64748B]">
                      <p className="line-clamp-2 text-[#334155]">
                        {course.summary}
                      </p>
                      <div className="space-y-1">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                          {course.location} · {course.mode.replace("_", " ")}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                          Deadline: {formatDate(course.deadline)}
                        </p>
                        <p className="flex items-center gap-1.5 font-semibold text-[#14265B]">
                          <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                          {lessonList.length} online study modules
                        </p>
                      </div>

                      {lessonList.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#14265B]">
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3 text-[#15803D]" />
                              Progress
                            </span>
                            <span>{progressPct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                            <div
                              className="h-full bg-[#EF863E]"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </CardContent>
                    <CardFooter className="border-t border-[#E5E7EB] pt-4">
                      <PrimaryButton size="sm" asChild className="w-full">
                        <Link href={`/applicant/courses/${course.slug}`}>
                          <BookOpen className="mr-1.5 h-3.5 w-3.5" />
                          {progressPct > 0 ? "Continue Studying" : "Study Online"}
                        </Link>
                      </PrimaryButton>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
