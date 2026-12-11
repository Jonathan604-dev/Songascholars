"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDemoStore } from "@/lib/store/demo-store";

export default function ApplicantProgramsPage() {
  const { programs, activities, opportunities } = useDemoStore((s) => s.db);
  const [search, setSearch] = React.useState("");
  const [audienceFilter, setAudienceFilter] = React.useState<"all" | "leadership" | "girls">("all");

  const filteredPrograms = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return programs.filter((prog) => {
      if (audienceFilter === "leadership" && prog.slug !== "leadership-academy") {
        return false;
      }
      if (audienceFilter === "girls" && prog.slug !== "girls-initiative") {
        return false;
      }
      if (!q) return true;
      const progActs = activities.filter((a) => a.programId === prog.id);
      return (
        prog.name.toLowerCase().includes(q) ||
        prog.description.toLowerCase().includes(q) ||
        progActs.some((a) => a.name.toLowerCase().includes(q))
      );
    });
  }, [programs, activities, search, audienceFilter]);

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Explore Programs">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search programs or activities..."
            />
            <div className="flex flex-wrap gap-2">
              {[
                { key: "all", label: "All Programs" },
                { key: "leadership", label: "Leadership Academy" },
                { key: "girls", label: "Girls Initiative" },
              ].map((tab) => (
                <SecondaryButton
                  key={tab.key}
                  size="sm"
                  tone="dark"
                  className={
                    audienceFilter === tab.key
                      ? "bg-[#14265B] text-white hover:bg-[#0E1B42]"
                      : ""
                  }
                  onClick={() =>
                    setAudienceFilter(tab.key as "all" | "leadership" | "girls")
                  }
                >
                  {tab.label}
                </SecondaryButton>
              ))}
            </div>
          </div>

          {filteredPrograms.length === 0 ? (
            <EmptyState
              title="No matching programs"
              description="Try clearing your search or program filter."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {filteredPrograms.map((program) => {
                const progActivities = activities.filter(
                  (a) => a.programId === program.id
                );
                const openOpp = opportunities.find(
                  (o) =>
                    o.programId === program.id &&
                    (o.status === "open" || o.status === "closing_soon")
                );

                return (
                  <Card
                    key={program.id}
                    className="flex flex-col justify-between border-t-4 border-t-[#EF863E]"
                  >
                    <CardHeader className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="orange">{program.audience}</Badge>
                        <StatusBadge status={program.status} />
                      </div>
                      <CardTitle className="text-2xl">{program.name}</CardTitle>
                      <p className="text-sm font-bold text-[#1F3A7A]">
                        {program.mission}
                      </p>
                    </CardHeader>

                    <CardContent className="space-y-5">
                      <p className="text-sm text-[#1E293B]">
                        {program.description}
                      </p>

                      <div className="space-y-2">
                        <p className="text-xs font-bold tracking-wider text-[#64748B] uppercase">
                          Activities & Status
                        </p>
                        <ul className="space-y-2">
                          {progActivities.map((act) => (
                            <li
                              key={act.id}
                              className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] px-3 py-2 text-sm"
                            >
                              <div>
                                <p className="font-bold text-[#14265B]">
                                  {act.name}
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  {act.description}
                                </p>
                              </div>
                              <StatusBadge
                                status={
                                  act.status === "planned"
                                    ? "planned"
                                    : act.status
                                }
                              />
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-[10px] bg-[#E6EAF4]/60 p-3.5 text-xs text-[#14265B]">
                        <strong>General eligibility:</strong> Young Africans aged
                        15–35 willing to learn and grow. Minors (15–17) require
                        parent/guardian consent.
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {openOpp ? (
                          <PrimaryButton size="sm" asChild>
                            <Link
                              href={`/applicant/applications/new?opportunityId=${openOpp.id}`}
                            >
                              Start Application
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          </PrimaryButton>
                        ) : (
                          <PrimaryButton size="sm" asChild>
                            <Link href="/applicant/opportunities">
                              View Opportunities
                            </Link>
                          </PrimaryButton>
                        )}
                        <SecondaryButton size="sm" asChild>
                          <Link href={`/programs/${program.slug}`}>
                            Public Program Page
                          </Link>
                        </SecondaryButton>
                      </div>
                    </CardContent>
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
