import { useDemoStore } from "@/lib/store/demo-store";
import { simulateLatency } from "./service-utils";
import type { SessionFeedback, Submission, UploadedDocument } from "@/types";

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
};
