"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { AnnouncementsList } from "@/components/dashboard/DashboardWidgets";
import { SearchInput } from "@/components/shared/SearchInput";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function ParticipantAnnouncementsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return scope.announcements;
    return scope.announcements.filter(
      (a) =>
        a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q)
    );
  }, [scope.announcements, search]);

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Announcements">
        <div className="space-y-6">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search announcements..."
          />
          <AnnouncementsList
            title={`Cohort & Program Announcements (${filtered.length})`}
            announcements={filtered}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
