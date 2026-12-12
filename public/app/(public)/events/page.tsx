"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, CalendarDays, List, MapPin } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { CalendarView } from "@/components/shared/CalendarView";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { EmptyState } from "@/components/shared/States";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { EventCard } from "@/components/public/PublicCards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function EventsPage() {
  const router = useRouter();
  const events = useDemoStore((s) => s.db.events);
  const [view, setView] = React.useState<"list" | "calendar">("list");
  const [selectedCategories, setSelectedCategories] = React.useState<string[]>([]);

  const filterByCategory = (items: typeof events) =>
    selectedCategories.length === 0
      ? items
      : items.filter((e) => selectedCategories.includes(e.category));

  const upcoming = filterByCategory(
    events
      .filter((e) => e.status === "upcoming")
      .sort((a, b) => a.date.localeCompare(b.date))
  );

  const past = filterByCategory(
    events
      .filter((e) => e.status === "past")
      .sort((a, b) => b.date.localeCompare(a.date))
  );

  const featuredUpcoming = upcoming[0];
  const remainingUpcoming = upcoming.slice(1);

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
        <PageHeader
          title="Events"
          description="Upcoming and past Songa Scholars Foundation workshops, information sessions, and community gatherings (all times in Kigali UTC+2)."
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterDropdown
            label="Category"
            options={[
              "Info Session",
              "Bootcamp",
              "Career Compass",
              "Tech Sisters",
              "Workshop",
              "Community",
            ].map((c) => ({ value: c, label: c }))}
            selected={selectedCategories}
            onChange={setSelectedCategories}
          />

          <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-white p-0.5">
            <Button
              type="button"
              variant={view === "list" ? "primaryDark" : "ghost"}
              size="sm"
              onClick={() => setView("list")}
            >
              <List className="h-4 w-4" />
              <span>Flyer Grid</span>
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
        </div>

        {view === "calendar" ? (
          <CalendarView
            items={filterByCategory(events).map((e) => ({
              id: e.id,
              title: e.title,
              date: e.date,
              timeLabel: e.startTime,
            }))}
            onSelectItem={(item) => {
              const target = events.find((e) => e.id === item.id);
              if (target) router.push(`/events/${target.slug}`);
            }}
          />
        ) : (
          <Tabs defaultValue="upcoming">
            <TabsList>
              <TabsTrigger value="upcoming">
                Upcoming ({upcoming.length})
              </TabsTrigger>
              <TabsTrigger value="past">Past ({past.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="upcoming" className="space-y-8">
              {upcoming.length === 0 ? (
                <EmptyState
                  title="No upcoming events match your filter"
                  description="Try clearing the category filter or view past events."
                />
              ) : (
                <>
                  {featuredUpcoming && (
                    <section className="grid overflow-hidden rounded-[16px] border border-[#E5E7EB] bg-[#F5F6FA] lg:grid-cols-2">
                      <Link
                        href={`/events/${featuredUpcoming.slug}`}
                        className="block focus:outline-none"
                      >
                        <CoverFlyerBanner
                          src={featuredUpcoming.coverImage}
                          alt={featuredUpcoming.title}
                          size="card"
                          className="h-full min-h-[240px]"
                        />
                      </Link>
                      <div className="flex flex-col justify-center space-y-4 p-6 sm:p-8">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="orange">
                            {featuredUpcoming.category}
                          </Badge>
                          {featuredUpcoming.isDemo && (
                            <Badge variant="outline">Sample</Badge>
                          )}
                          <StatusBadge status={featuredUpcoming.status} />
                        </div>
                        <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                          <Link
                            href={`/events/${featuredUpcoming.slug}`}
                            className="hover:underline decoration-[#EF863E] underline-offset-4"
                          >
                            {featuredUpcoming.title}
                          </Link>
                        </h2>
                        <p className="text-sm text-[#475569]">
                          {featuredUpcoming.description}
                        </p>
                        <div className="space-y-1 text-xs text-[#64748B]">
                          <p className="flex items-center gap-2">
                            <Calendar
                              className="h-3.5 w-3.5 text-[#EF863E]"
                              aria-hidden="true"
                            />
                            <span>
                              {formatDate(featuredUpcoming.date)} ·{" "}
                              {featuredUpcoming.startTime}–
                              {featuredUpcoming.endTime} (Kigali)
                            </span>
                          </p>
                          <p className="flex items-center gap-2">
                            <MapPin
                              className="h-3.5 w-3.5 text-[#EF863E]"
                              aria-hidden="true"
                            />
                            <span>
                              {featuredUpcoming.location} ·{" "}
                              {featuredUpcoming.mode === "online"
                                ? "Online"
                                : "In person"}
                            </span>
                          </p>
                        </div>
                        <div className="pt-1">
                          <PrimaryButton asChild size="sm">
                            <Link href={`/events/${featuredUpcoming.slug}`}>
                              View &amp; Register
                            </Link>
                          </PrimaryButton>
                        </div>
                      </div>
                    </section>
                  )}

                  {remainingUpcoming.length > 0 && (
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                      {remainingUpcoming.map((event) => (
                        <EventCard key={event.id} event={event} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </TabsContent>
            <TabsContent value="past">
              {past.length === 0 ? (
                <EmptyState
                  title="No past events match your filter"
                  description="Try clearing the category filter."
                />
              ) : (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {past.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </main>
  );
}
