"use client";

import * as React from "react";
import { toast } from "sonner";
import { liveApplicationsApi, liveCoordinatorApi } from "@/lib/api/live-services";
import {
  buildScopedCacheKey,
  getMemoryCachedEntry,
  invalidateEntityCache,
} from "@/lib/cache/idb-cache";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { runSoon } from "@/lib/utils/run-soon";

export interface CoordinatorProgramSummary {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  audience: string;
  status: string;
  activitiesCount: number;
  cohortsCount: number;
  opportunitiesCount: number;
}

export interface CoordinatorActivitySummary {
  id: string;
  programId: string;
  name: string;
  status: string;
  plannedYear: number | null;
  type: string;
}

export interface CoordinatorStats {
  assignedProgramsCount: number;
  activitiesCount: number;
  activeActivitiesCount: number;
  totalCohorts: number;
  activeCohorts: number;
  upcomingCohorts: number;
  completedCohorts: number;
  totalOpportunities: number;
  openOpportunities: number;
  totalApplications: number;
  pendingReviews: number;
  infoRequiredCount: number;
  acceptedCount: number;
  enrolledApplicationsCount: number;
  waitlistedCount: number;
  rejectedCount: number;
  totalParticipants: number;
  activeParticipants: number;
  completedParticipants: number;
  averageProgressPercent: number;
  assignedMentorsCount: number;
  totalSessions: number;
  upcomingSessionsCount: number;
  completedSessionsCount: number;
  attendanceTotalRecords: number;
  attendancePresentCount: number;
  attendanceRatePercent: number;
  totalEvents: number;
  upcomingEventsCount: number;
  totalEventRsvps: number;
  announcementsCount: number;
  unreadNotificationsCount: number;
}

export interface CoordinatorPendingApplication {
  id: string;
  reference: string;
  status: string;
  recommendation: string | null;
  submittedAt: string | null;
  updatedAt: string;
  applicantName: string;
  applicantEmail: string;
  opportunityTitle: string;
  programName: string;
}

export interface CoordinatorCohortRow {
  id: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  location: string;
  capacity: number;
  enrolledCount: number;
  mentorCount: number;
  activityName: string;
  programName: string;
}

export interface CoordinatorOpportunityRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  status: string;
  deadline: string | null;
  programName: string;
  applicationCount: number;
}

export interface CoordinatorSessionRow {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string | null;
  status: string;
  cohortName: string;
  trainerName: string;
}

export interface CoordinatorEventRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  mode: string;
  capacity: number | null;
  status: string;
  rsvpCount: number;
}

export interface CoordinatorActivityLog {
  id: string;
  module: string;
  action: string;
  description: string;
  status: string;
  timestamp: string;
}

export interface CoordinatorOverviewData {
  coordinator: {
    id: string;
    email: string;
    role: string;
  };
  programs: CoordinatorProgramSummary[];
  activities: CoordinatorActivitySummary[];
  stats: CoordinatorStats;
  applicationsByStatus: {
    status: string;
    rawStatus: string;
    count: number;
  }[];
  pendingApplications: CoordinatorPendingApplication[];
  cohorts: CoordinatorCohortRow[];
  opportunities: CoordinatorOpportunityRow[];
  upcomingSessions: CoordinatorSessionRow[];
  upcomingEvents: CoordinatorEventRow[];
  recentActivity: CoordinatorActivityLog[];
  generatedAt: string;
}

const RELEVANT_SOCKET_ENTITIES = new Set([
  "programs",
  "applications",
  "learning",
  "events",
  "opportunities",
  "notifications",
  "cms",
]);

export function useCoordinatorOverview(userId: string | undefined) {
  const initialCached = userId
    ? getMemoryCachedEntry<CoordinatorOverviewData>(
        buildScopedCacheKey(userId, "programs", "/programs/coordinator/overview")
      )?.data ?? null
    : null;
  const [data, setData] = React.useState<CoordinatorOverviewData | null>(initialCached);
  const [isLoading, setIsLoading] = React.useState(!initialCached);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [socketConnected, setSocketConnected] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<string | null>(null);

  const fetchOverview = React.useCallback(
    async (opts?: { forceFresh?: boolean; silent?: boolean }) => {
      if (!userId) return;
      if (!opts?.silent) {
        setIsRefreshing(true);
      }
      setError(null);

      try {
        const res = await liveCoordinatorApi.getOverview<CoordinatorOverviewData>(
          userId,
          Boolean(opts?.forceFresh)
        );
        setData(res);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not load your home page. Please try again.";
        setError(msg);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [userId]
  );

  // Initial SWR fetch (returns cached IndexedDB snapshot immediately if available,
  // then revalidates via ETag / 304)
  React.useEffect(() => runSoon(() => {
    if (!userId) {
      setIsLoading(false);
      return;
    }
    void fetchOverview({ forceFresh: false, silent: true });
  }), [userId, fetchOverview]);

  // Real-time Socket.IO subscription + connection indicator
  React.useEffect(() => {
    if (!userId) return;
    const socket = connectRealtimeSocket();
    const cancelFirst = runSoon(() => setSocketConnected(socket.connected));

    const onConnect = () => {
      setSocketConnected(true);
    };
    const onDisconnect = () => setSocketConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsubInvalidate = subscribeCacheInvalidation((event) => {
      if (RELEVANT_SOCKET_ENTITIES.has(event.entity)) {
        void fetchOverview({ forceFresh: true, silent: true });
      }
    });

    const unsubNotif = subscribeLiveNotifications(() => {
      void fetchOverview({ forceFresh: true, silent: true });
    });

    return () => {
      cancelFirst();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsubInvalidate();
      unsubNotif();
    };
  }, [userId, fetchOverview]);

  // Real DB mutation: quick application status update
  const decideApplication = React.useCallback(
    async (applicationId: string, status: string, note?: string) => {
      await liveApplicationsApi.decide(applicationId, status, note);
      await invalidateEntityCache("programs");
      await invalidateEntityCache("applications");
      toast.success(`Application updated to ${status.replace(/_/g, " ")}.`);
      await fetchOverview({ forceFresh: true, silent: true });
    },
    [fetchOverview]
  );

  // Real DB mutation: create cohort
  const createCohort = React.useCallback(
    async (payload: {
      activityId: string;
      name: string;
      startDate: string;
      endDate: string;
      location: string;
      capacity: number;
      status?: string;
    }) => {
      await liveCoordinatorApi.createCohort(payload);
      await invalidateEntityCache("programs");
      toast.success(`Cohort "${payload.name}" saved.`);
      await fetchOverview({ forceFresh: true, silent: true });
    },
    [fetchOverview]
  );

  return {
    data,
    isLoading,
    isRefreshing,
    error,
    socketConnected,
    lastSyncedAt,
    refresh: () => fetchOverview({ forceFresh: true }),
    decideApplication,
    createCohort,
  };
}
