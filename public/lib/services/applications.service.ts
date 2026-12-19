import type {
  Application,
  ApplicationStatus,
  ListParams,
  Paginated,
} from "@/types";
import { useDemoStore } from "@/lib/store/demo-store";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { refreshAfterStaffWrite } from "@/lib/api/staff-sync";
import type { Row } from "@/lib/api/public-normalizers";
import { mapLiveApplication } from "@/features/applications/live-application-adapter";
import { IS_LIVE } from "./live-helpers";
import { generateReference } from "@/lib/utils/formatters";
import { paginateList, simulateLatency } from "./service-utils";

export type ApplicationDraftInput = Omit<
  Application,
  "id" | "reference" | "status" | "updatedAt" | "history" | "reviewNotes"
>;

export interface ApplicationsService {
  list(
    params: ListParams & {
      applicantId?: string;
      programId?: string;
      status?: ApplicationStatus[];
    }
  ): Promise<Paginated<Application>>;
  get(id: string): Promise<Application | null>;
  createDraft(input: ApplicationDraftInput): Promise<Application>;
  updateDraft(
    id: string,
    input: Partial<ApplicationDraftInput>
  ): Promise<Application>;
  submit(id: string): Promise<Application>;
  changeStatus(
    id: string,
    status: ApplicationStatus,
    note?: string
  ): Promise<Application>;
  withdraw(id: string): Promise<Application>;
  deleteDraft(id: string): Promise<void>;
}

export const mockApplicationsService: ApplicationsService = {
  async list(params) {
    await simulateLatency();
    const { applications } = useDemoStore.getState().db;
    let filtered = [...applications];

    if (params.applicantId) {
      filtered = filtered.filter((a) => a.applicantId === params.applicantId);
    }
    if (params.programId) {
      filtered = filtered.filter((a) => a.programId === params.programId);
    }
    if (params.status && params.status.length > 0) {
      filtered = filtered.filter((a) => params.status!.includes(a.status));
    }
    if (params.search) {
      const q = params.search.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.reference.toLowerCase().includes(q) ||
          a.personal.firstName.toLowerCase().includes(q) ||
          a.personal.lastName.toLowerCase().includes(q)
      );
    }

    filtered.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    return paginateList(filtered, params);
  },

  async get(id) {
    await simulateLatency();
    return (
      useDemoStore.getState().db.applications.find((a) => a.id === id) ?? null
    );
  },

  async createDraft(input) {
    await simulateLatency();
    const store = useDemoStore.getState();
    const nextSeq = store.db.applications.length + 1;
    const nowIso = new Date().toISOString();
    const created: Application = {
      ...input,
      id: `app_${Date.now()}`,
      reference: generateReference(nextSeq),
      status: "draft",
      reviewNotes: [],
      updatedAt: nowIso,
      history: [],
    };
    store.updateDb((db) => ({
      ...db,
      applications: [created, ...db.applications],
    }));
    return created;
  },

  async updateDraft(id, input) {
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let updatedApp: Application | null = null;
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      applications: db.applications.map((app) => {
        if (app.id !== id) return app;
        updatedApp = { ...app, ...input, updatedAt: nowIso };
        return updatedApp;
      }),
    }));
    if (!updatedApp) throw new Error("Application draft not found.");
    return updatedApp;
  },

  async submit(id) {
    await simulateLatency();
    const store = useDemoStore.getState();
    const actorId = store.session?.userId ?? "usr_demo_applicant";
    const nowIso = new Date().toISOString();
    let submittedApp: Application | null = null;

    store.updateDb((db) => {
      const applications = db.applications.map((app) => {
        if (app.id !== id) return app;
        const from = app.status;
        submittedApp = {
          ...app,
          status: "submitted",
          submittedAt: app.submittedAt ?? nowIso,
          updatedAt: nowIso,
          history: [
            ...app.history,
            {
              id: `hist_${Date.now()}`,
              changedById: actorId,
              changedAt: nowIso,
              from,
              to: "submitted",
              note: "Submitted in demo mode",
            },
          ],
        };
        return submittedApp;
      });

      const auditLogs = [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "submit",
          module: "applications",
          timestamp: nowIso,
          description: `Submitted application ${id} (simulated)`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ];

      return { ...db, applications, auditLogs };
    });

    if (!submittedApp) throw new Error("Application not found.");
    return submittedApp;
  },

  async changeStatus(id, status, note) {
    if (IS_LIVE) {
      if (status === "withdrawn") await liveApplicationsApi.withdraw(id, note);
      else await liveApplicationsApi.decide(id, status, note?.trim() || undefined);
      await refreshAfterStaffWrite();
      return mapLiveApplication(
        (await liveApplicationsApi.getById(id, useDemoStore.getState().session?.userId ?? "staff")) as Row
      );
    }
    await simulateLatency();
    const store = useDemoStore.getState();
    const actorId = store.session?.userId ?? "usr_demo_manager";
    const nowIso = new Date().toISOString();
    let updatedApp: Application | null = null;

    store.updateDb((db) => {
      let targetApplicantId = "";
      let targetRef = "";

      const applications = db.applications.map((app) => {
        if (app.id !== id) return app;
        targetApplicantId = app.applicantId;
        targetRef = app.reference;
        updatedApp = {
          ...app,
          status,
          updatedAt: nowIso,
          history: [
            ...app.history,
            {
              id: `hist_${Date.now()}`,
              changedById: actorId,
              changedAt: nowIso,
              from: app.status,
              to: status,
              note,
            },
          ],
        };
        return updatedApp;
      });

      // When enrolled, transition applicant user to participant (Section 7.1)
      const users =
        status === "enrolled" && targetApplicantId
          ? db.users.map((u) =>
              u.id === targetApplicantId && u.role === "applicant"
                ? { ...u, role: "participant" as const }
                : u
            )
          : db.users;

      const notifications = targetApplicantId
        ? [
            {
              id: `ntf_${Date.now()}`,
              userId: targetApplicantId,
              title: `Application ${targetRef} updated`,
              body: `Status changed to ${status.replace(/_/g, " ")}.${note ? ` Note: ${note}` : ""}`,
              category: "Application" as const,
              read: false,
              createdAt: nowIso,
            },
            ...db.notifications,
          ]
        : db.notifications;

      const auditLogs = [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: status === "accepted" || status === "rejected" ? "approve" : "edit",
          module: "applications",
          timestamp: nowIso,
          description: `Changed application ${targetRef} status to ${status}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ];

      return { ...db, applications, users, notifications, auditLogs };
    });

    if (!updatedApp) throw new Error("Application not found.");
    return updatedApp;
  },

  async withdraw(id) {
    return this.changeStatus(id, "withdrawn", "Withdrawn by applicant");
  },

  async deleteDraft(id) {
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      applications: db.applications.filter(
        (a) => !(a.id === id && a.status === "draft")
      ),
    }));
  },
};
