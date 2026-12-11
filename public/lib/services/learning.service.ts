import { useDemoStore } from "@/lib/store/demo-store";
import { simulateLatency } from "./service-utils";
import type {
  Assessment,
  Assignment,
  AttendanceRecord,
  DirectMessage,
  LearningMaterial,
  SessionFeedback,
  Submission,
  TrainingSession,
  UploadedDocument,
} from "@/types";

export const learningService = {
  async toggleMaterialCompleted(
    materialId: string,
    participantId: string
  ): Promise<boolean> {
    await simulateLatency();
    let nowCompleted = false;
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      learningMaterials: db.learningMaterials.map((mat) => {
        if (mat.id !== materialId) return mat;
        const current = mat.completedByParticipantIds ?? [];
        const exists = current.includes(participantId);
        nowCompleted = !exists;
        return {
          ...mat,
          completedByParticipantIds: exists
            ? current.filter((id) => id !== participantId)
            : [...current, participantId],
        };
      }),
    }));
    return nowCompleted;
  },

  async submitAssignment(input: {
    assignmentId: string;
    participantId: string;
    textResponse: string;
    attachment?: UploadedDocument;
  }): Promise<Submission> {
    await simulateLatency();
    const store = useDemoStore.getState();
    const assignment = store.db.assignments.find(
      (a) => a.id === input.assignmentId
    );
    const nowIso = new Date().toISOString();
    const isLate = assignment
      ? new Date(nowIso).getTime() > new Date(assignment.dueDate).getTime()
      : false;
    const status: Submission["status"] = isLate ? "late" : "submitted";

    let savedSubmission: Submission | null = null;
    store.updateDb((db) => {
      const existing = db.submissions.find(
        (s) =>
          s.assignmentId === input.assignmentId &&
          s.participantId === input.participantId
      );
      if (existing) {
        savedSubmission = {
          ...existing,
          status,
          submittedAt: nowIso,
          textResponse: input.textResponse.trim(),
          attachment: input.attachment ?? existing.attachment,
        };
        return {
          ...db,
          submissions: db.submissions.map((s) =>
            s.id === existing.id ? savedSubmission! : s
          ),
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              userId: input.participantId,
              action: "edit",
              module: "assignments",
              timestamp: nowIso,
              description: `Updated assignment submission for ${assignment?.title ?? input.assignmentId}`,
              status: "success" as const,
            },
            ...db.auditLogs,
          ],
        };
      }

      savedSubmission = {
        id: `sub_${Date.now()}`,
        assignmentId: input.assignmentId,
        participantId: input.participantId,
        status,
        submittedAt: nowIso,
        textResponse: input.textResponse.trim(),
        attachment: input.attachment,
      };
      return {
        ...db,
        submissions: [savedSubmission, ...db.submissions],
        notifications: assignment
          ? [
              {
                id: `ntf_${Date.now()}`,
                userId: assignment.createdBy,
                title: "New assignment submission",
                body: `A participant submitted "${assignment.title}".`,
                category: "Training" as const,
                read: false,
                createdAt: nowIso,
              },
              ...db.notifications,
            ]
          : db.notifications,
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: input.participantId,
            action: "create",
            module: "assignments",
            timestamp: nowIso,
            description: `Submitted assignment ${assignment?.title ?? input.assignmentId}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });

    if (!savedSubmission) throw new Error("Failed to save submission.");
    return savedSubmission;
  },

  async submitFeedback(
    input: Omit<SessionFeedback, "id" | "createdAt">
  ): Promise<SessionFeedback> {
    await simulateLatency();
    const record: SessionFeedback = {
      ...input,
      id: `fbk_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      sessionFeedback: [record, ...db.sessionFeedback],
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: input.participantId,
          action: "create",
          module: "training",
          timestamp: record.createdAt,
          description: `Submitted cohort feedback (rating ${input.rating}/5)`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
    return record;
  },

  async createSession(
    input: Omit<TrainingSession, "id">
  ): Promise<TrainingSession> {
    await simulateLatency();
    const created: TrainingSession = {
      ...input,
      id: `ses_${Date.now()}`,
    };
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => {
      const cohort = db.cohorts.find((c) => c.id === input.cohortId);
      const notifications = (cohort?.participantIds ?? []).map((pid) => ({
        id: `ntf_${Date.now()}_${pid}`,
        userId: pid,
        title: `New training session: ${created.title}`,
        body: `Scheduled on ${created.date} at ${created.startTime} (${created.location ?? "Online"}).`,
        category: "Training" as const,
        read: false,
        createdAt: nowIso,
      }));
      return {
        ...db,
        trainingSessions: [created, ...db.trainingSessions],
        notifications: [...notifications, ...db.notifications],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: input.trainerId,
            action: "create",
            module: "training",
            timestamp: nowIso,
            description: `Created training session ${created.title}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    return created;
  },

  async updateSession(
    sessionId: string,
    patch: Partial<TrainingSession>,
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => {
      const target = db.trainingSessions.find((s) => s.id === sessionId);
      const cohort = db.cohorts.find((c) => c.id === target?.cohortId);
      const notifyStatusChange =
        patch.status === "cancelled" || patch.status === "rescheduled";
      const notifications =
        notifyStatusChange && target
          ? (cohort?.participantIds ?? []).map((pid) => ({
              id: `ntf_${Date.now()}_${pid}`,
              userId: pid,
              title: `Session ${patch.status}: ${target.title}`,
              body: patch.rescheduleReason
                ? `Reason: ${patch.rescheduleReason}`
                : `Updated date/time: ${patch.date ?? target.date} ${patch.startTime ?? target.startTime}`,
              category: "Training" as const,
              read: false,
              createdAt: nowIso,
            }))
          : [];

      return {
        ...db,
        trainingSessions: db.trainingSessions.map((s) =>
          s.id === sessionId ? { ...s, ...patch } : s
        ),
        notifications: [...notifications, ...db.notifications],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "edit",
            module: "training",
            timestamp: nowIso,
            description: `Updated training session ${target?.title ?? sessionId}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
  },

  async saveAttendanceBatch(
    sessionId: string,
    entries: {
      participantId: string;
      status: AttendanceRecord["status"];
      note?: string;
    }[],
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => {
      const remaining = db.attendanceRecords.filter(
        (r) =>
          !(
            r.sessionId === sessionId &&
            entries.some((e) => e.participantId === r.participantId)
          )
      );
      const created: AttendanceRecord[] = entries.map((e) => ({
        id: `att_${sessionId}_${e.participantId}`,
        sessionId,
        participantId: e.participantId,
        status: e.status,
        note: e.note,
      }));
      return {
        ...db,
        attendanceRecords: [...created, ...remaining],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "edit",
            module: "attendance",
            timestamp: nowIso,
            description: `Recorded attendance for ${entries.length} participants in session ${sessionId}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
  },

  async saveMaterial(
    input: Omit<LearningMaterial, "id" | "addedAt"> & { id?: string }
  ): Promise<LearningMaterial> {
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let saved: LearningMaterial | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const updated = db.learningMaterials.map((m) => {
          if (m.id !== input.id) return m;
          saved = { ...m, ...input };
          return saved;
        });
        return { ...db, learningMaterials: updated };
      }
      saved = {
        ...input,
        id: `mat_${Date.now()}`,
        addedAt: nowIso,
        completedByParticipantIds: [],
      };
      return {
        ...db,
        learningMaterials: [saved, ...db.learningMaterials],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: input.addedBy,
            action: "create",
            module: "materials",
            timestamp: nowIso,
            description: `Added learning material "${saved.title}"`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save material.");
    return saved;
  },

  async deleteMaterial(materialId: string, actorId: string): Promise<void> {
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      learningMaterials: db.learningMaterials.filter((m) => m.id !== materialId),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "delete",
          module: "materials",
          timestamp: new Date().toISOString(),
          description: `Removed learning material ${materialId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async createAssignment(
    input: Omit<Assignment, "id">
  ): Promise<Assignment> {
    await simulateLatency();
    const created: Assignment = { ...input, id: `asg_${Date.now()}` };
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => {
      const cohort = db.cohorts.find((c) => c.id === input.cohortId);
      const notifications = (cohort?.participantIds ?? []).map((pid) => ({
        id: `ntf_${Date.now()}_${pid}`,
        userId: pid,
        title: `New assignment: ${created.title}`,
        body: `Due ${created.dueDate.slice(0, 10)}.`,
        category: "Training" as const,
        read: false,
        createdAt: nowIso,
      }));
      return {
        ...db,
        assignments: [created, ...db.assignments],
        notifications: [...notifications, ...db.notifications],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: input.createdBy,
            action: "create",
            module: "assignments",
            timestamp: nowIso,
            description: `Created assignment "${created.title}"`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    return created;
  },

  async gradeSubmission(
    submissionId: string,
    score: number,
    feedback: string,
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => {
      const target = db.submissions.find((s) => s.id === submissionId);
      const notifications = target
        ? [
            {
              id: `ntf_${Date.now()}`,
              userId: target.participantId,
              title: "Assignment graded",
              body: `Score: ${score}. ${feedback}`,
              category: "Training" as const,
              read: false,
              createdAt: nowIso,
            },
          ]
        : [];
      return {
        ...db,
        submissions: db.submissions.map((s) =>
          s.id === submissionId
            ? { ...s, status: "graded", score, feedback }
            : s
        ),
        notifications: [...notifications, ...db.notifications],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "edit",
            module: "assessments",
            timestamp: nowIso,
            description: `Graded submission ${submissionId} with score ${score}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
  },

  async createAssessment(
    input: Omit<Assessment, "id" | "date">
  ): Promise<Assessment> {
    await simulateLatency();
    const created: Assessment = {
      ...input,
      id: `asm_${Date.now()}`,
      date: new Date().toISOString(),
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      assessments: [created, ...db.assessments],
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: input.evaluatorId,
          action: "create",
          module: "assessments",
          timestamp: created.date,
          description: `Recorded rubric assessment for participant ${input.participantId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
    return created;
  },

  async sendMessage(
    input: Omit<DirectMessage, "id" | "createdAt" | "read">
  ): Promise<DirectMessage> {
    await simulateLatency();
    const msg: DirectMessage = {
      ...input,
      id: `msg_${Date.now()}`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      directMessages: [msg, ...db.directMessages],
      notifications: [
        {
          id: `ntf_${Date.now()}`,
          userId: input.recipientId,
          title: `New message: ${input.subject}`,
          body: input.body.slice(0, 100),
          category: "Message" as const,
          read: false,
          createdAt: msg.createdAt,
        },
        ...db.notifications,
      ],
    }));
    return msg;
  },
};
