"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, List } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { CalendarView } from "@/components/shared/CalendarView";
import { EmptyState } from "@/components/shared/States";
import { EventCard } from "@/components/public/PublicCards";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDemoStore } from "@/lib/store/demo-store";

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
            <TabsContent value="upcoming">
              {upcoming.length === 0 ? (
                <EmptyState
                  title="No upcoming events match your filter"
                  description="Try clearing the category filter or view past events."
                />
              ) : (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {upcoming.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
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
