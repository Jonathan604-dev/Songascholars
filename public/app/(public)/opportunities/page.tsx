"use client";

import * as React from "react";
import Link from "next/link";
import { LayoutGrid, List } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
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
  ProgramOriginBadge,
} from "@/components/public/PublicCards";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Opportunity } from "@/types";

const STATUS_PRIORITY: Record<Opportunity["status"], number> = {
  open: 0,
  closing_soon: 1,
  coming_soon: 2,
  closed: 3,
  draft: 4,
};

/**
 * Interleaves opportunities across programs within each status tier so
 * Leadership Academy and Girls Initiative openings appear visibly mixed.
 */
function mixOpportunitiesByProgram(items: Opportunity[]): Opportunity[] {
  const orderedByTier = [...items].sort((a, b) => {
    const tierDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (tierDiff !== 0) return tierDiff;
    return b.opensAt.localeCompare(a.opensAt);
  });

  const queues = new Map<string, Opportunity[]>();
  for (const item of orderedByTier) {
    const bucket = queues.get(item.programId) ?? [];
    bucket.push(item);
    queues.set(item.programId, bucket);
  }

  const mixed: Opportunity[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const bucket of queues.values()) {
      const next = bucket.shift();
      if (next) {
        mixed.push(next);
        added = true;
      }
    }
  }
  return mixed;
}

export default function OpportunitiesPage() {
  const { opportunities, programs } = useDemoStore((s) => s.db);
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [search, setSearch] = React.useState("");
  const [selectedPrograms, setSelectedPrograms] = React.useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = React.useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = React.useState<string[]>([]);
  const [selectedModes, setSelectedModes] = React.useState<string[]>([]);
  const [sortBy, setSortBy] = React.useState<"mixed" | "deadline" | "newest">(
    "mixed"
  );
  const [notifyOpp, setNotifyOpp] = React.useState<Opportunity | null>(null);

  const publicOpportunities = React.useMemo(
    () => opportunities.filter((o) => o.status !== "draft"),
    [opportunities]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = publicOpportunities.filter((opp) => {
      const prog = programs.find((p) => p.id === opp.programId);
      if (
        q &&
        !opp.title.toLowerCase().includes(q) &&
        !opp.summary.toLowerCase().includes(q) &&
        !(prog?.name.toLowerCase().includes(q) ?? false)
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

    if (sortBy === "deadline") {
      return [...list].sort((a, b) => a.deadline.localeCompare(b.deadline));
    }
    if (sortBy === "newest") {
      return [...list].sort((a, b) => b.opensAt.localeCompare(a.opensAt));
    }
    return mixOpportunitiesByProgram(list);
  }, [
    publicOpportunities,
    programs,
    search,
    selectedPrograms,
    selectedCategories,
    selectedStatuses,
    selectedModes,
    sortBy,
  ]);

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
        <PageHeader
          title="Opportunities"
          description="Scroll through all opportunities mixed across Songa Leadership Academy and Songa Girls Initiative, with each opening clearly labeled by program."
        />

        {/* Quick Program Tabs + Filters Toolbar */}
        <div className="flex flex-col gap-3 rounded-[12px] border border-[#E5E7EB] bg-[#F5F6FA] p-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
            <Button
              type="button"
              size="sm"
              variant={selectedPrograms.length === 0 ? "primaryDark" : "outline"}
              onClick={() => setSelectedPrograms([])}
            >
              All Programs ({publicOpportunities.length})
            </Button>
            {programs.map((prog) => {
              const count = publicOpportunities.filter(
                (o) => o.programId === prog.id
              ).length;
              const isSelected =
                selectedPrograms.length === 1 && selectedPrograms[0] === prog.id;
              return (
                <Button
                  key={prog.id}
                  type="button"
                  size="sm"
                  variant={isSelected ? "primaryDark" : "outline"}
                  onClick={() =>
                    setSelectedPrograms(isSelected ? [] : [prog.id])
                  }
                >
                  {prog.name} ({count})
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search opportunities by title or program..."
            />

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={sortBy}
                onValueChange={(v) =>
                  setSortBy(v as "mixed" | "deadline" | "newest")
                }
              >
                <SelectTrigger className="h-9 w-[195px]">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mixed">Sort: Mixed Programs</SelectItem>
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <FilterDropdown
                label="Program"
                options={programs.map((p) => ({ value: p.id, label: p.name }))}
                selected={selectedPrograms}
                onChange={setSelectedPrograms}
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
                onChange={setSelectedCategories}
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
              <FilterDropdown
                label="Mode"
                options={[
                  { value: "in_person", label: "In person" },
                  { value: "online", label: "Online" },
                  { value: "hybrid", label: "Hybrid" },
                ]}
                selected={selectedModes}
                onChange={setSelectedModes}
              />
            </div>

            <span className="text-xs font-bold text-[#64748B]">
              Showing {filtered.length} of {publicOpportunities.length}{" "}
              opportunities
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No matching opportunities"
            description="Try clearing a filter or searching with another keyword."
          />
        ) : view === "grid" ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((opp) => (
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
            {filtered.map((opp) => {
              const program = programs.find((p) => p.id === opp.programId);
              const is2027 = opp.status === "coming_soon";
              return (
                <div
                  key={opp.id}
                  className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                >
                  <Link
                    href={`/opportunities/${opp.slug}`}
                    className="block shrink-0 sm:w-44 focus:outline-none"
                  >
                    <CoverFlyerBanner
                      src={opp.coverImage}
                      alt={opp.title}
                      size="thumb"
                    />
                  </Link>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {opp.isDemo && <Badge variant="outline">Sample</Badge>}
                      <StatusBadge status={opp.status} />
                      <ProgramOriginBadge program={program} />
                      <span className="text-xs font-bold text-[#64748B]">
                        {opp.category}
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
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <SecondaryButton size="sm" asChild>
                      <Link href={`/opportunities/${opp.slug}`}>
                        View details
                      </Link>
                    </SecondaryButton>
                    {is2027 && (
                      <PrimaryButton size="sm" onClick={() => setNotifyOpp(opp)}>
                        Notify me
                      </PrimaryButton>
                    )}
                  </div>
                </div>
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
    </main>
  );
}
