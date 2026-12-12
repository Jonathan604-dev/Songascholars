"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, MapPin } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { SearchInput } from "@/components/shared/SearchInput";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { NotifyMeDialog } from "@/components/public/PublicCards";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge, formatDate } from "@/lib/utils/formatters";
import type { Opportunity } from "@/types";

export default function ApplicantOpportunitiesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { opportunities, programs, applications } = state.db;

  const [search, setSearch] = React.useState("");
  const [selectedStatuses, setSelectedStatuses] = React.useState<string[]>([]);
  const [selectedPrograms, setSelectedPrograms] = React.useState<string[]>([]);
  const [notifyOpp, setNotifyOpp] = React.useState<Opportunity | null>(null);

  const applicantAge = calculateAge(user?.dateOfBirth);

  const myAppsByOpp = React.useMemo(() => {
    const map = new Map<string, { id: string; status: string }>();
    applications
      .filter((a) => a.applicantId === user?.id)
      .forEach((a) => {
        map.set(a.opportunityId, { id: a.id, status: a.status });
      });
    return map;
  }, [applications, user?.id]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return opportunities
      .filter((o) => o.status !== "draft")
      .filter((o) => {
        if (
          q &&
          !o.title.toLowerCase().includes(q) &&
          !o.summary.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (
          selectedStatuses.length > 0 &&
          !selectedStatuses.includes(o.status)
        ) {
          return false;
        }
        if (
          selectedPrograms.length > 0 &&
          !selectedPrograms.includes(o.programId)
        ) {
          return false;
        }
        return true;
      });
  }, [opportunities, search, selectedStatuses, selectedPrograms]);

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Opportunities">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E5E7EB] bg-white p-4">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search opportunities..."
            />
            <div className="flex flex-wrap gap-2">
              <FilterDropdown
                label="Program"
                options={programs.map((p) => ({
                  value: p.id,
                  label: p.shortName,
                }))}
                selected={selectedPrograms}
                onChange={setSelectedPrograms}
              />
              <FilterDropdown
                label="Status"
                options={[
                  { value: "open", label: "Open" },
                  { value: "closing_soon", label: "Closing Soon" },
                  { value: "coming_soon", label: "Coming in 2027" },
                  { value: "closed", label: "Closed" },
                ]}
                selected={selectedStatuses}
                onChange={setSelectedStatuses}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching opportunities"
              description="Try clearing filters to view available Songa opportunities."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((opp) => {
                const program = programs.find((p) => p.id === opp.programId);
                const existingApp = myAppsByOpp.get(opp.id);
                const is2027 = opp.status === "coming_soon";
                const isClosed = opp.status === "closed";

                const ageMismatch =
                  applicantAge !== null &&
                  (applicantAge < opp.ageMin || applicantAge > opp.ageMax);

                return (
                  <Card
                    key={opp.id}
                    className="flex flex-col justify-between overflow-hidden"
                  >
                    <CoverFlyerBanner
                      src={opp.coverImage}
                      alt={opp.title}
                      size="card"
                    />
                    <CardHeader className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline">Sample</Badge>
                          <StatusBadge status={opp.status} />
                        </div>
                        {existingApp && (
                          <Badge variant="success">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>
                              Applied ({existingApp.status.replace(/_/g, " ")})
                            </span>
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="text-lg">{opp.title}</CardTitle>
                      <p className="text-xs font-bold text-[#D9702A]">
                        {program?.name}
                      </p>
                    </CardHeader>

                    <CardContent className="space-y-3 text-sm">
                      <p className="text-xs text-[#64748B]">{opp.summary}</p>
                      <div className="space-y-1 text-xs text-[#64748B]">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                          <span>
                            {opp.location} · {opp.mode.replace(/_/g, " ")}
                          </span>
                        </p>
                        {!is2027 && (
                          <p className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                            <span>Deadline: {formatDate(opp.deadline)}</span>
                          </p>
                        )}
                      </div>

                      {ageMismatch && (
                        <p className="flex items-start gap-1.5 rounded-[8px] bg-[#FEF3C7] p-2.5 text-[11px] text-[#B45309]">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Note: This opportunity targets ages {opp.ageMin}–
                            {opp.ageMax} (your profile age is {applicantAge}).
                          </span>
                        </p>
                      )}
                      {opp.genderFocus === "female" && (
                        <p className="rounded-[8px] bg-[#FDEEE3] p-2 text-[11px] font-medium text-[#14265B]">
                          Eligibility focus: Girls and young women.
                        </p>
                      )}
                    </CardContent>

                    <CardFooter className="gap-2">
                      {is2027 ? (
                        <PrimaryButton
                          size="sm"
                          className="w-full"
                          onClick={() => setNotifyOpp(opp)}
                        >
                          Notify me (2027)
                        </PrimaryButton>
                      ) : existingApp ? (
                        <SecondaryButton size="sm" asChild className="w-full">
                          <Link
                            href={
                              existingApp.status === "draft"
                                ? `/applicant/applications/new?draftId=${existingApp.id}`
                                : `/applicant/applications/${existingApp.id}`
                            }
                          >
                            {existingApp.status === "draft"
                              ? "Continue Draft"
                              : "View Application"}
                          </Link>
                        </SecondaryButton>
                      ) : isClosed ? (
                        <SecondaryButton size="sm" disabled className="w-full">
                          Closed
                        </SecondaryButton>
                      ) : (
                        <PrimaryButton size="sm" asChild className="w-full">
                          <Link
                            href={`/applicant/applications/new?opportunityId=${opp.id}`}
                          >
                            Apply Now
                          </Link>
                        </PrimaryButton>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <NotifyMeDialog
          opportunity={notifyOpp}
          open={Boolean(notifyOpp)}
          onOpenChange={(open) => !open && setNotifyOpp(null)}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
