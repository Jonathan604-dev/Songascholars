import { useDemoStore } from "@/lib/store/demo-store";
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
    cohortId: string;
    actorId: string;
  }): Promise<Enrollment> {
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let createdEnrollment: Enrollment | null = null;

    useDemoStore.getState().updateDb((db) => {
      const targetApp = db.applications.find(
        (a) => a.id === input.applicationId
      );
      if (!targetApp) return db;

      const existing = db.enrollments.find(
        (e) =>
          e.participantId === targetApp.applicantId &&
          e.cohortId === input.cohortId
      );
      createdEnrollment = existing ?? {
        id: `enr_${Date.now()}`,
        participantId: targetApp.applicantId,
        cohortId: input.cohortId,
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
                  note: `Enrolled into cohort ${input.cohortId}`,
                },
              ],
            }
          : app
      );

      const cohorts = db.cohorts.map((c) =>
        c.id === input.cohortId &&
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
          description: `Enrolled applicant ${targetApp.reference} into cohort ${input.cohortId}`,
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
