"use client";

import * as React from "react";
import Link from "next/link";
import { LayoutGrid, List } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { PagePagination } from "@/components/shared/PagePagination";
import { EmptyState } from "@/components/shared/States";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  NotifyMeDialog,
  OpportunityCard,
} from "@/components/public/PublicCards";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Opportunity } from "@/types";

export default function OpportunitiesPage() {
  const { opportunities, programs } = useDemoStore((s) => s.db);
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [search, setSearch] = React.useState("");
  const [selectedPrograms, setSelectedPrograms] = React.useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = React.useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = React.useState<string[]>([]);
  const [selectedModes, setSelectedModes] = React.useState<string[]>([]);
  const [sortBy, setSortBy] = React.useState<"deadline" | "newest">("deadline");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(9);
  const [notifyOpp, setNotifyOpp] = React.useState<Opportunity | null>(null);

  const publicOpportunities = React.useMemo(
    () => opportunities.filter((o) => o.status !== "draft"),
    [opportunities]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = publicOpportunities.filter((opp) => {
      if (
        q &&
        !opp.title.toLowerCase().includes(q) &&
        !opp.summary.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (
        selectedPrograms.length > 0 &&
        !selectedPrograms.includes(opp.programId)
      ) {
        return false;
      }
      if (
        selectedCategories.length > 0 &&
        !selectedCategories.includes(opp.category)
      ) {
        return false;
      }
      if (
        selectedStatuses.length > 0 &&
        !selectedStatuses.includes(opp.status)
      ) {
        return false;
      }
      if (selectedModes.length > 0 && !selectedModes.includes(opp.mode)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "deadline") {
        return a.deadline.localeCompare(b.deadline);
      }
      return b.opensAt.localeCompare(a.opensAt);
    });
  }, [
    publicOpportunities,
    search,
    selectedPrograms,
    selectedCategories,
    selectedStatuses,
    selectedModes,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
        <PageHeader
          title="Opportunities"
          description="Explore open Songa cohorts, school sessions, volunteer roles, and programs planned for 2027."
        />

        {/* Filters toolbar */}
        <div className="flex flex-col gap-3 rounded-[12px] border border-[#E5E7EB] bg-[#F5F6FA] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search opportunities..."
            />

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v as "deadline" | "newest")}
              >
                <SelectTrigger className="h-9 w-[170px]">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="deadline">Sort: Deadline</SelectItem>
                  <SelectItem value="newest">Sort: Newest</SelectItem>
                </SelectContent>
              </Select>

              <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-white p-0.5">
                <Button
                  type="button"
                  variant={view === "grid" ? "primaryDark" : "ghost"}
                  size="sm"
                  aria-label="Grid view"
                  onClick={() => setView("grid")}
                >
                  <LayoutGrid className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant={view === "list" ? "primaryDark" : "ghost"}
                  size="sm"
                  aria-label="List view"
                  onClick={() => setView("list")}
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Program"
              options={programs.map((p) => ({ value: p.id, label: p.shortName }))}
              selected={selectedPrograms}
              onChange={(next) => {
                setSelectedPrograms(next);
                setPage(1);
              }}
            />
            <FilterDropdown
              label="Category"
              options={[
                "Bootcamp",
                "Training",
                "School Session",
                "Mentorship",
                "Volunteer",
                "Course",
              ].map((c) => ({ value: c, label: c }))}
              selected={selectedCategories}
              onChange={(next) => {
                setSelectedCategories(next);
                setPage(1);
              }}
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
              onChange={(next) => {
                setSelectedStatuses(next);
                setPage(1);
              }}
            />
            <FilterDropdown
              label="Mode"
              options={[
                { value: "in_person", label: "In person" },
                { value: "online", label: "Online" },
                { value: "hybrid", label: "Hybrid" },
              ]}
              selected={selectedModes}
              onChange={(next) => {
                setSelectedModes(next);
                setPage(1);
              }}
            />
          </div>
        </div>

        {paginated.length === 0 ? (
          <EmptyState
            title="No matching opportunities"
            description="Try clearing a filter or searching with another keyword."
          />
        ) : view === "grid" ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {paginated.map((opp) => (
              <OpportunityCard
                key={opp.id}
                opportunity={opp}
                program={programs.find((p) => p.id === opp.programId)}
                onNotifyClick={setNotifyOpp}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {paginated.map((opp) => {
              const program = programs.find((p) => p.id === opp.programId);
              const is2027 = opp.status === "coming_soon";
              return (
                <div
                  key={opp.id}
                  className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {opp.isDemo && <Badge variant="outline">Sample</Badge>}
                      <StatusBadge status={opp.status} />
                      <span className="text-xs font-bold text-[#64748B]">
                        {program?.shortName} · {opp.category}
                      </span>
                    </div>
                    <h2 className="font-serif text-lg font-bold text-[#14265B]">
                      <Link
                        href={`/opportunities/${opp.slug}`}
                        className="hover:underline decoration-[#EF863E] underline-offset-4"
                      >
                        {opp.title}
                      </Link>
                    </h2>
                    <p className="text-sm text-[#64748B]">{opp.summary}</p>
                    <p className="text-xs text-[#64748B]">
                      {opp.location} ·{" "}
                      {is2027
                        ? "Planned for 2027"
                        : `Deadline: ${formatDate(opp.deadline)}`}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {is2027 ? (
                      <PrimaryButton size="sm" onClick={() => setNotifyOpp(opp)}>
                        Notify me
                      </PrimaryButton>
                    ) : (
                      <SecondaryButton size="sm" asChild>
                        <Link href={`/opportunities/${opp.slug}`}>
                          View details
                        </Link>
                      </SecondaryButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <PagePagination
          page={currentPage}
          pageSize={pageSize}
          total={filtered.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          pageSizeOptions={[6, 9, 12]}
        />
      </div>

      <NotifyMeDialog
        opportunity={notifyOpp}
        open={Boolean(notifyOpp)}
        onOpenChange={(open) => !open && setNotifyOpp(null)}
      />
    </main>
  );
}
