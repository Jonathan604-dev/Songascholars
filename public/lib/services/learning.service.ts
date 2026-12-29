import { useDemoStore } from "@/lib/store/demo-store";
import { liveMentorApi } from "@/lib/api/live-services";
import { refreshAfterMentorWrite } from "@/lib/api/mentor-sync";
import { siteConfig } from "@/lib/config/site.config";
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

const IS_LIVE = !siteConfig.demoMode;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v?: string) => Boolean(v && UUID_RE.test(v));
const isUrl = (v?: string) => {
  if (!v?.trim()) return false;
  try {
    return Boolean(new URL(v.trim()));
  } catch {
    return false;
  }
};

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
    if (IS_LIVE) {
      const res = await liveMentorApi.createSession({
        cohortId: input.cohortId,
        title: input.title,
        date: input.date.slice(0, 10),
        startTime: input.startTime,
        endTime: input.endTime,
        ...(input.location?.trim() ? { location: input.location.trim() } : {}),
        ...(isUrl(input.meetingLink) ? { meetingLink: input.meetingLink!.trim() } : {}),
        ...(isUuid(input.trainerId) ? { trainerId: input.trainerId } : {}),
      });
      await refreshAfterMentorWrite();
      return { ...input, id: String(res?.id ?? `ses_${Date.now()}`) };
    }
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
    if (IS_LIVE) {
      void actorId;
      await liveMentorApi.updateSession(sessionId, {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.date ? { date: patch.date.slice(0, 10) } : {}),
        ...(patch.startTime ? { startTime: patch.startTime } : {}),
        ...(patch.endTime ? { endTime: patch.endTime } : {}),
        ...(patch.location !== undefined ? { location: patch.location ?? "" } : {}),
        ...(isUrl(patch.meetingLink) ? { meetingLink: patch.meetingLink!.trim() } : {}),
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.rescheduleReason ? { rescheduleReason: patch.rescheduleReason } : {}),
      });
      await refreshAfterMentorWrite();
      return;
    }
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
    if (IS_LIVE) {
      void actorId;
      await liveMentorApi.saveAttendance(
        sessionId,
        entries.map((e) => ({
          participantId: e.participantId,
          status: e.status,
          ...(e.note?.trim() ? { note: e.note.trim() } : {}),
        }))
      );
      await refreshAfterMentorWrite();
      return;
    }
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
    if (IS_LIVE) {
      const body = {
        title: input.title,
        type: input.type,
        category: input.category,
        ...(isUrl(input.url) ? { url: input.url!.trim() } : {}),
      };
      let id = input.id;
      if (input.id) {
        await liveMentorApi.updateMaterial(input.id, body);
      } else {
        const res = await liveMentorApi.createMaterial({ cohortId: input.cohortId, ...body });
        id = String(res?.id ?? `mat_${Date.now()}`);
      }
      await refreshAfterMentorWrite();
      return { ...input, id: id!, addedAt: new Date().toISOString() };
    }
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
    if (IS_LIVE) {
      void actorId;
      await liveMentorApi.deleteMaterial(materialId);
      await refreshAfterMentorWrite();
      return;
    }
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
    if (IS_LIVE) {
      const due = new Date(input.dueDate);
      const res = await liveMentorApi.createAssignment({
        cohortId: input.cohortId,
        title: input.title,
        description: input.description,
        dueDate: Number.isNaN(due.getTime()) ? input.dueDate : due.toISOString(),
        ...(input.maxScore ? { maxScore: input.maxScore } : {}),
      });
      await refreshAfterMentorWrite();
      return { ...input, id: String(res?.id ?? `asg_${Date.now()}`) };
    }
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
    actorId: string,
    status: "graded" | "returned_for_revision" = "graded"
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveMentorApi.gradeSubmission(
        submissionId,
        Math.round(score),
        feedback.trim() || undefined,
        status
      );
      await refreshAfterMentorWrite();
      return;
    }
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
            ? { ...s, status, score, feedback }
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
    if (IS_LIVE) {
      const date = new Date().toISOString().slice(0, 10);
      const res = await liveMentorApi.createAssessment({
        participantId: input.participantId,
        cohortId: input.cohortId,
        date,
        scores: input.scores,
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      });
      await refreshAfterMentorWrite();
      return { ...input, id: String(res?.id ?? `asm_${Date.now()}`), date };
    }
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
    if (IS_LIVE) {
      const res = await liveMentorApi.sendMessage(input.recipientId, input.subject, input.body);
      await refreshAfterMentorWrite();
      return {
        ...input,
        id: String(res?.id ?? `msg_${Date.now()}`),
        createdAt: res?.created_at ? String(res.created_at) : new Date().toISOString(),
        read: false,
      };
    }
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
