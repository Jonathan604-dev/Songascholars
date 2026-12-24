import { useDemoStore } from "@/lib/store/demo-store";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { liveStaffApi } from "@/lib/api/staff-api";
import { refreshAfterStaffWrite } from "@/lib/api/staff-sync";
import { normalizeEvaluation } from "@/lib/api/staff-normalizers";
import { normalizeEvent, type Row } from "@/lib/api/public-normalizers";
import {
  IS_LIVE,
  compact,
  idOf,
  isUuid,
  newSlug,
  toDateOnly,
  toIsoDateTime,
  toSlug,
  uuidOr,
} from "./live-helpers";
import { simulateLatency } from "./service-utils";
import type {
  Announcement,
  Application,
  ApplicationStatus,
  Cohort,
  Enrollment,
  Event,
  Program,
  ProgramActivity,
  ProgramEvaluation,
  RoleKey,
} from "@/types";

export const operationsService = {
  async addApplicationReviewNote(input: {
    applicationId: string;
    authorId: string;
    authorRole: RoleKey;
    note: string;
    visibleToApplicant: boolean;
  }): Promise<void> {
    if (IS_LIVE) {
      await liveApplicationsApi.addNote(
        input.applicationId,
        input.note.trim(),
        input.visibleToApplicant
      );
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      applications: db.applications.map((app) =>
        app.id === input.applicationId
          ? {
              ...app,
              updatedAt: nowIso,
              reviewNotes: [
                ...app.reviewNotes,
                {
                  id: `note_${Date.now()}`,
                  authorId: input.authorId,
                  authorRole: input.authorRole,
                  note: input.note.trim(),
                  createdAt: nowIso,
                  visibleToApplicant: input.visibleToApplicant,
                },
              ],
            }
          : app
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: input.authorId,
          action: "edit",
          module: "applications",
          timestamp: nowIso,
          description: `Added review note to application ${input.applicationId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async recommendApplication(input: {
    applicationId: string;
    recommendation: NonNullable<Application["recommendation"]>;
    reason: string;
    actorId: string;
    actorRole: RoleKey;
  }): Promise<void> {
    if (IS_LIVE) {
      await liveApplicationsApi.recommend(
        input.applicationId,
        input.recommendation,
        input.reason.trim()
      );
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => {
      const target = db.applications.find((a) => a.id === input.applicationId);
      const nextStatus =
        target?.status === "submitted" ? "under_review" : target?.status;
      return {
        ...db,
        applications: db.applications.map((app) => {
          if (app.id !== input.applicationId) return app;
          return {
            ...app,
            recommendation: input.recommendation,
            status: nextStatus ?? app.status,
            updatedAt: nowIso,
            reviewNotes: [
              ...app.reviewNotes,
              {
                id: `note_${Date.now()}`,
                authorId: input.actorId,
                authorRole: input.actorRole,
                note: `Recommendation (${input.recommendation}): ${input.reason.trim()}`,
                createdAt: nowIso,
                visibleToApplicant: false,
              },
            ],
            history:
              target?.status === "submitted"
                ? [
                    ...app.history,
                    {
                      id: `hist_${Date.now()}`,
                      changedById: input.actorId,
                      changedAt: nowIso,
                      from: "submitted",
                      to: "under_review",
                      note: `Coordinator recommended ${input.recommendation}`,
                    },
                  ]
                : app.history,
          };
        }),
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: input.actorId,
            action: "edit",
            module: "applications",
            timestamp: nowIso,
            description: `Recommended ${input.recommendation} for application ${target?.reference ?? input.applicationId}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
  },

  async enrollApplicantIntoCohort(input: {
    applicationId: string;
    /** Without a class, the applicant joins the class of the course. */
    cohortId?: string;
    actorId: string;
  }): Promise<Enrollment> {
    if (IS_LIVE) {
      const res = (await liveApplicationsApi.enroll(input.applicationId, input.cohortId)) as Row;
      await refreshAfterStaffWrite();
      const row = ((res?.enrollment as Row | undefined) ?? res ?? {}) as Row;
      return {
        id: String(row.id ?? `enr_${Date.now()}`),
        participantId: String(row.participant_id ?? row.participantId ?? ""),
        cohortId: String(row.cohort_id ?? input.cohortId ?? ""),
        status: "active",
        progressPercent: 0,
      };
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let createdEnrollment: Enrollment | null = null;

    useDemoStore.getState().updateDb((db) => {
      const targetApp = db.applications.find(
        (a) => a.id === input.applicationId
      );
      if (!targetApp) return db;
      const cohortId =
        input.cohortId ??
        db.cohorts.find((c) =>
          db.activities.some(
            (a) => a.id === c.activityId && a.programId === targetApp.programId
          )
        )?.id;
      if (!cohortId) return db;

      const existing = db.enrollments.find(
        (e) =>
          e.participantId === targetApp.applicantId &&
          e.cohortId === cohortId
      );
      createdEnrollment = existing ?? {
        id: `enr_${Date.now()}`,
        participantId: targetApp.applicantId,
        cohortId,
        status: "active",
        progressPercent: 0,
      };

      const applications = db.applications.map((app) =>
        app.id === targetApp.id
          ? {
              ...app,
              status: "enrolled" as const,
              updatedAt: nowIso,
              history: [
                ...app.history,
                {
                  id: `hist_${Date.now()}`,
                  changedById: input.actorId,
                  changedAt: nowIso,
                  from: app.status,
                  to: "enrolled" as const,
                  note: `Enrolled into cohort ${cohortId}`,
                },
              ],
            }
          : app
      );

      const cohorts = db.cohorts.map((c) =>
        c.id === cohortId &&
        !c.participantIds.includes(targetApp.applicantId)
          ? {
              ...c,
              participantIds: [...c.participantIds, targetApp.applicantId],
            }
          : c
      );

      const enrollments = existing
        ? db.enrollments
        : [createdEnrollment, ...db.enrollments];

      const users = db.users.map((u) =>
        u.id === targetApp.applicantId && u.role === "applicant"
          ? { ...u, role: "participant" as const }
          : u
      );

      const notifications = [
        {
          id: `ntf_${Date.now()}`,
          userId: targetApp.applicantId,
          title: `Welcome! Enrolled for ${targetApp.reference}`,
          body: "Your application has been enrolled into a Songa cohort. Your account now has Participant access.",
          category: "Application" as const,
          read: false,
          createdAt: nowIso,
        },
        ...db.notifications,
      ];

      const auditLogs = [
        {
          id: `aud_${Date.now()}`,
          userId: input.actorId,
          action: "edit",
          module: "participants",
          timestamp: nowIso,
          description: `Enrolled applicant ${targetApp.reference} into cohort ${cohortId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ];

      return {
        ...db,
        applications,
        cohorts,
        enrollments,
        users,
        notifications,
        auditLogs,
      };
    });

    if (!createdEnrollment) {
      throw new Error("Application not found for enrollment.");
    }
    return createdEnrollment;
  },

  async toggleMentorAssignment(input: {
    cohortId: string;
    mentorId: string;
    assign: boolean;
    actorId: string;
  }): Promise<void> {
    if (IS_LIVE) {
      await liveStaffApi.toggleMentor({
        cohortId: input.cohortId,
        mentorId: input.mentorId,
        assign: input.assign,
      });
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      cohorts: db.cohorts.map((c) => {
        if (c.id !== input.cohortId) return c;
        const nextMentors = input.assign
          ? Array.from(new Set([...c.mentorIds, input.mentorId]))
          : c.mentorIds.filter((id) => id !== input.mentorId);
        return { ...c, mentorIds: nextMentors };
      }),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: input.actorId,
          action: "edit",
          module: "staff",
          timestamp: nowIso,
          description: `${input.assign ? "Assigned" : "Unassigned"} mentor ${input.mentorId} ${input.assign ? "to" : "from"} cohort ${input.cohortId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async updateEnrollment(
    enrollmentId: string,
    patch: Partial<Enrollment>,
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.updateEnrollment(
        enrollmentId,
        compact({ status: patch.status, progressPercent: patch.progressPercent })
      );
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      enrollments: db.enrollments.map((e) =>
        e.id === enrollmentId ? { ...e, ...patch } : e
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "participants",
          timestamp: new Date().toISOString(),
          description: `Updated enrollment ${enrollmentId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async saveEvent(
    input: Omit<Event, "id" | "registrations" | "isDemo"> & { id?: string },
    actorId: string
  ): Promise<Event> {
    if (IS_LIVE) {
      void actorId;
      const body = compact({
        title: input.title,
        category: input.category,
        description: input.description,
        date: toDateOnly(input.date),
        startTime: input.startTime,
        endTime: input.endTime,
        location: input.location,
        mode: input.mode,
        capacity: input.capacity ? Math.round(input.capacity) : undefined,
        status: input.status,
        programId: uuidOr(input.programId),
        coverImageUrl: input.coverImage,
      });
      const res = input.id
        ? await liveStaffApi.updateEvent(input.id, body)
        : await liveStaffApi.createEvent({ ...body, slug: input.slug || newSlug(input.title) });
      await refreshAfterStaffWrite();
      return normalizeEvent({ ...input, ...(res as Row) });
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let saved: Event | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const events = db.events.map((e) => {
          if (e.id !== input.id) return e;
          saved = { ...e, ...input };
          return saved;
        });
        return {
          ...db,
          events,
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              userId: actorId,
              action: "edit",
              module: "events",
              timestamp: nowIso,
              description: `Updated event "${saved?.title ?? input.id}"`,
              status: "success" as const,
            },
            ...db.auditLogs,
          ],
        };
      }
      saved = {
        ...input,
        id: `evt_${Date.now()}`,
        registrations: 0,
        isDemo: true,
      };
      return {
        ...db,
        events: [saved, ...db.events],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "events",
            timestamp: nowIso,
            description: `Created event "${saved.title}"`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save event.");
    return saved;
  },

  async createAnnouncement(
    input: Omit<Announcement, "id" | "publishedAt">
  ): Promise<Announcement> {
    if (IS_LIVE) {
      const res = await liveStaffApi.createAnnouncement(
        compact({
          programId: uuidOr(input.programId),
          cohortId: uuidOr(input.cohortId),
          title: input.title,
          body: input.body,
          audience: input.audience,
        })
      );
      await refreshAfterStaffWrite();
      return {
        ...input,
        id: idOf(res, `ann_${Date.now()}`),
        publishedAt: new Date().toISOString(),
      };
    }
    await simulateLatency();
    const created: Announcement = {
      ...input,
      id: `ann_${Date.now()}`,
      publishedAt: new Date().toISOString(),
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      announcements: [created, ...db.announcements],
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: input.authorId,
          action: "create",
          module: "content",
          timestamp: created.publishedAt,
          description: `Published announcement "${created.title}"`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
    return created;
  },

  async bulkDecideApplications(input: {
    applicationIds: string[];
    status: Extract<ApplicationStatus, "accepted" | "rejected" | "waitlisted">;
    note?: string;
    actorId: string;
  }): Promise<void> {
    if (IS_LIVE) {
      void input.actorId;
      const failed: string[] = [];
      for (const id of input.applicationIds) {
        try {
          await liveApplicationsApi.decide(id, input.status, input.note?.trim() || undefined);
        } catch {
          failed.push(id);
        }
      }
      await refreshAfterStaffWrite();
      if (failed.length > 0) {
        throw new Error(
          `${failed.length} of ${input.applicationIds.length} applications could not be updated.`
        );
      }
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    const idSet = new Set(input.applicationIds);

    useDemoStore.getState().updateDb((db) => {
      const affected = db.applications.filter((a) => idSet.has(a.id));
      const applications = db.applications.map((app) => {
        if (!idSet.has(app.id)) return app;
        return {
          ...app,
          status: input.status,
          updatedAt: nowIso,
          history: [
            ...app.history,
            {
              id: `hist_${Date.now()}_${app.id}`,
              changedById: input.actorId,
              changedAt: nowIso,
              from: app.status,
              to: input.status,
              note: input.note?.trim() || `Decision: ${input.status}`,
            },
          ],
        };
      });

      const newNotifications = affected.map((app) => ({
        id: `ntf_${Date.now()}_${app.id}`,
        userId: app.applicantId,
        title: `Decision on ${app.reference}`,
        body: `Your application status is now ${input.status}.${input.note ? ` Note: ${input.note}` : ""}`,
        category: "Application" as const,
        read: false,
        createdAt: nowIso,
        link: `/applicant/applications/${app.id}`,
      }));

      const auditLogs = [
        {
          id: `aud_${Date.now()}`,
          userId: input.actorId,
          action: "approve",
          module: "applications",
          timestamp: nowIso,
          description: `Marked ${affected.length} application(s) as ${input.status}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ];

      return {
        ...db,
        applications,
        notifications: [...newNotifications, ...db.notifications],
        auditLogs,
      };
    });
  },

  async saveProgram(
    input: Partial<Program> & { name: string; audience: string; mission: string; description: string },
    actorId: string
  ): Promise<Program> {
    if (IS_LIVE) {
      void actorId;
      const body = compact({
        name: input.name,
        shortName: input.shortName || input.name,
        audience: input.audience,
        description: input.description,
        mission: input.mission,
        status: input.status,
      });
      const res = input.id
        ? await liveStaffApi.updateProgram(input.id, body)
        : await liveStaffApi.createProgram({ ...body, slug: input.slug || toSlug(input.name) });
      await refreshAfterStaffWrite();
      const row = res as Row;
      return {
        coordinatorIds: [],
        activityIds: [],
        ...input,
        id: idOf(res, input.id ?? `prg_${Date.now()}`),
        slug: String(row?.slug ?? input.slug ?? toSlug(input.name)),
        shortName: input.shortName || input.name,
        status: input.status ?? "active",
      } as Program;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let saved: Program | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const programs = db.programs.map((p) => {
          if (p.id !== input.id) return p;
          saved = { ...p, ...input };
          return saved;
        });
        return {
          ...db,
          programs,
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              userId: actorId,
              action: "edit",
              module: "programs",
              timestamp: nowIso,
              description: `Updated program "${input.name}"`,
              status: "success" as const,
            },
            ...db.auditLogs,
          ],
        };
      }
      saved = {
        id: `prg_${Date.now()}`,
        slug:
          input.slug ??
          input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        name: input.name.trim(),
        shortName: input.shortName?.trim() || input.name.trim(),
        audience: input.audience.trim(),
        description: input.description.trim(),
        mission: input.mission.trim(),
        status: input.status ?? "active",
        managerId: actorId,
        coordinatorIds: input.coordinatorIds ?? [],
        activityIds: [],
      };
      return {
        ...db,
        programs: [saved, ...db.programs],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "programs",
            timestamp: nowIso,
            description: `Created demo program "${saved.name}"`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save program.");
    return saved;
  },

  async saveCohort(
    input: Omit<Cohort, "id" | "participantIds"> & { id?: string },
    actorId: string
  ): Promise<Cohort> {
    if (IS_LIVE) {
      void actorId;
      if (input.id) {
        throw new Error("Editing an existing cohort isn't available on the live server yet.");
      }
      if (!isUuid(input.activityId)) throw new Error("Choose an activity for this cohort.");
      const res = await liveStaffApi.createCohort(
        compact({
          activityId: input.activityId,
          name: input.name,
          startDate: toIsoDateTime(input.startDate),
          endDate: toIsoDateTime(input.endDate),
          location: input.location,
          capacity: Math.round(input.capacity),
          status: input.status,
          mentorIds: input.mentorIds.filter((id) => isUuid(id)),
        })
      );
      await refreshAfterStaffWrite();
      return { ...input, id: idOf(res, `coh_${Date.now()}`), participantIds: [] };
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let saved: Cohort | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const cohorts = db.cohorts.map((c) => {
          if (c.id !== input.id) return c;
          saved = { ...c, ...input };
          return saved;
        });
        return { ...db, cohorts };
      }
      saved = {
        ...input,
        id: `coh_${Date.now()}`,
        participantIds: [],
      };
      return {
        ...db,
        cohorts: [saved, ...db.cohorts],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "programs",
            timestamp: nowIso,
            description: `Created cohort "${saved.name}"`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save cohort.");
    return saved;
  },

  async launchPlannedActivity(
    activityId: string,
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.updateActivityStatus(activityId, { status: "active", plannedYear: null });
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      activities: db.activities.map((a) =>
        a.id === activityId ? { ...a, status: "active" as const } : a
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "approve",
          module: "programs",
          timestamp: nowIso,
          description: `Confirmed launch of planned activity ${activityId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async createActivity(
    input: Omit<ProgramActivity, "id">,
    actorId: string
  ): Promise<ProgramActivity> {
    if (IS_LIVE) {
      void input;
      void actorId;
      throw new Error("Creating activities isn't available on the live server yet.");
    }
    await simulateLatency();
    const created: ProgramActivity = { ...input, id: `act_${Date.now()}` };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      activities: [created, ...db.activities],
      programs: db.programs.map((p) =>
        p.id === input.programId
          ? { ...p, activityIds: [...p.activityIds, created.id] }
          : p
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "create",
          module: "programs",
          timestamp: new Date().toISOString(),
          description: `Created activity "${created.name}"`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
    return created;
  },

  async toggleCoordinatorProgram(input: {
    programId: string;
    coordinatorId: string;
    assign: boolean;
    actorId: string;
  }): Promise<void> {
    if (IS_LIVE) {
      const db = useDemoStore.getState().db;
      const coordinator = db.users.find((u) => u.id === input.coordinatorId);
      const current = new Set(
        coordinator?.assignedProgramIds ??
          db.programs.filter((p) => p.coordinatorIds.includes(input.coordinatorId)).map((p) => p.id)
      );
      if (input.assign) current.add(input.programId);
      else current.delete(input.programId);
      await liveStaffApi.updateUser(input.coordinatorId, {
        assignedProgramIds: [...current].filter((id) => isUuid(id)),
      });
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      programs: db.programs.map((p) => {
        if (p.id !== input.programId) return p;
        const nextCoords = input.assign
          ? Array.from(new Set([...p.coordinatorIds, input.coordinatorId]))
          : p.coordinatorIds.filter((id) => id !== input.coordinatorId);
        return { ...p, coordinatorIds: nextCoords };
      }),
      users: db.users.map((u) => {
        if (u.id !== input.coordinatorId) return u;
        const current = u.assignedProgramIds ?? [];
        const nextPrograms = input.assign
          ? Array.from(new Set([...current, input.programId]))
          : current.filter((id) => id !== input.programId);
        return { ...u, assignedProgramIds: nextPrograms };
      }),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: input.actorId,
          action: "edit",
          module: "staff",
          timestamp: new Date().toISOString(),
          description: `${input.assign ? "Assigned" : "Unassigned"} coordinator ${input.coordinatorId} ${input.assign ? "to" : "from"} ${input.programId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async saveEvaluation(
    input: Omit<ProgramEvaluation, "id" | "updatedAt"> & { id?: string },
    actorId: string
  ): Promise<ProgramEvaluation> {
    if (IS_LIVE) {
      void actorId;
      const body = compact({
        programId: input.programId,
        activityId: uuidOr(input.activityId),
        objectives: input.objectives.filter((o) => o.trim()),
        expectedOutcomes: input.expectedOutcomes.filter((o) => o.trim()),
        indicators: input.indicators.map((i) => ({ ...i })),
        notes: input.notes?.trim() || undefined,
        recommendations: input.recommendations?.trim() || undefined,
        status: input.status,
      });
      const res = input.id
        ? await liveStaffApi.updateEvaluation(input.id, body)
        : await liveStaffApi.createEvaluation(body);
      await refreshAfterStaffWrite();
      return normalizeEvaluation({ ...input, ...(res as Row) });
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let saved: ProgramEvaluation | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const evaluations = db.evaluations.map((ev) => {
          if (ev.id !== input.id) return ev;
          saved = { ...ev, ...input, updatedAt: nowIso };
          return saved;
        });
        return { ...db, evaluations };
      }
      saved = {
        ...input,
        id: `evl_${Date.now()}`,
        updatedAt: nowIso,
      };
      return {
        ...db,
        evaluations: [saved, ...db.evaluations],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "reports",
            timestamp: nowIso,
            description: `Saved program evaluation (${saved.status})`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save evaluation.");
    return saved;
  },

  async updateCertificateStatus(
    certificateId: string,
    status: "approved" | "issued",
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      if (status === "approved") await liveStaffApi.approveCertificate(certificateId);
      else await liveStaffApi.issueCertificate(certificateId);
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      certificates: db.certificates.map((c) =>
        c.id === certificateId
          ? {
              ...c,
              status,
              issuedAt: status === "issued" ? nowIso : c.issuedAt,
            }
          : c
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "approve",
          module: "certificates",
          timestamp: nowIso,
          description: `Marked certificate ${certificateId} as ${status}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },
};
