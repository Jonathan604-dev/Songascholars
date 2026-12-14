"use client";

import * as React from "react";
import { Clock, Megaphone, Search } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";

export default function ApplicantAnnouncementsPage() {
  const { data, loading } = useStudentWorkspace();
  const [search, setSearch] = React.useState("");

  const items = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.announcements ?? []).filter((a) => {
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q) ||
        (a.cohortName ?? "").toLowerCase().includes(q) ||
        (a.programName ?? "").toLowerCase().includes(q)
      );
    });
  }, [data?.announcements, search]);

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Announcements">
        {loading && !data ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-[12px]" />
            <Skeleton className="h-24 w-full rounded-[12px]" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search announcements..."
                className="bg-white pl-9"
              />
            </div>

            {items.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <Megaphone className="mb-2 h-8 w-8 text-[#94A3B8]" />
                  <p className="font-serif text-base font-bold text-[#14265B]">
                    No announcements found
                  </p>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Program and cohort updates from coordinators will appear here.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {items.map((an) => (
                  <Card key={an.id}>
                    <CardContent className="space-y-2 pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="orange">
                            {an.cohortName || an.programName || "Songa Program"}
                          </Badge>
                          <span className="text-xs text-[#64748B]">
                            By {an.authorName}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDate(an.publishedAt)}
                        </span>
                      </div>
                      <h3 className="font-serif text-lg font-bold text-[#14265B]">
                        {an.title}
                      </h3>
                      <p className="whitespace-pre-line text-sm text-[#475569]">
                        {an.body}
                      </p>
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
