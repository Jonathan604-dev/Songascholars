import { mockApplicationsService } from "./applications.service";
import { mockAuthService } from "./auth.service";
import { learningService } from "./learning.service";
import { operationsService } from "./operations.service";
import { cmsService } from "./cms.service";
import { financeService } from "./finance.service";
import { adminService } from "./admin.service";
import { useDemoStore } from "@/lib/store/demo-store";
import { liveApplicationsApi, livePublicApi } from "@/lib/api/live-services";
import { siteConfig } from "@/lib/config/site.config";
import { paginateList, simulateLatency } from "./service-utils";
import type {
  Article,
  AuditLog,
  ContactMessage,
  Event,
  EventRegistration,
  ListParams,
  NewsletterSubscriber,
  Notification,
  Opportunity,
  Program,
  User,
} from "@/types";

export const authService = mockAuthService;
export const applicationsService = mockApplicationsService;
export {
  learningService,
  operationsService,
  cmsService,
  financeService,
  adminService,
};

export const programsService = {
  async list(): Promise<Program[]> {
    await simulateLatency();
    return useDemoStore.getState().db.programs;
  },
  async getBySlug(slug: string): Promise<Program | null> {
    await simulateLatency();
    return (
      useDemoStore.getState().db.programs.find((p) => p.slug === slug) ?? null
    );
  },
};

export const opportunitiesService = {
  async list(
    params: ListParams & { programId?: string; status?: Opportunity["status"][] } = {}
  ) {
    await simulateLatency();
    let items = [...useDemoStore.getState().db.opportunities];
    if (params.programId) {
      items = items.filter((o) => o.programId === params.programId);
    }
    if (params.status?.length) {
      items = items.filter((o) => params.status!.includes(o.status));
    }
    if (params.search) {
      const q = params.search.toLowerCase();
      items = items.filter(
        (o) =>
          o.title.toLowerCase().includes(q) ||
          o.summary.toLowerCase().includes(q)
      );
    }
    return paginateList(items, params);
  },
  async getBySlug(slug: string): Promise<Opportunity | null> {
    await simulateLatency();
    return (
      useDemoStore.getState().db.opportunities.find((o) => o.slug === slug) ??
      null
    );
  },
  async registerNotifyMe(opportunityId: string, email: string): Promise<void> {
    if (!siteConfig.demoMode) {
      const slug =
        useDemoStore.getState().db.opportunities.find((o) => o.id === opportunityId)
          ?.slug ?? opportunityId;
      await livePublicApi.notifyMe(slug, email.trim().toLowerCase());
      return;
    }
    await simulateLatency();
    const normalized = email.trim().toLowerCase();
    useDemoStore.getState().updateDb((db) => {
      const exists = db.notifyWaitlist.some(
        (w) => w.opportunityId === opportunityId && w.email === normalized
      );
      if (exists) return db;
      return {
        ...db,
        notifyWaitlist: [
          {
            opportunityId,
            email: normalized,
            createdAt: new Date().toISOString(),
          },
          ...db.notifyWaitlist,
        ],
      };
    });
  },
};

export const eventsService = {
  async list(params: ListParams & { status?: Event["status"] } = {}) {
    await simulateLatency();
    let items = [...useDemoStore.getState().db.events];
    if (params.status) {
      items = items.filter((e) => e.status === params.status);
    }
    return paginateList(items, params);
  },
  async register(
    eventId: string,
    input: { name: string; email: string; phone?: string }
  ): Promise<EventRegistration> {
    if (!siteConfig.demoMode) {
      const slug =
        useDemoStore.getState().db.events.find((e) => e.id === eventId)?.slug ?? eventId;
      const phone = input.phone?.trim();
      await livePublicApi.registerEvent(slug, {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        ...(phone ? { phone } : {}),
      });
      return {
        id: `evr_${Date.now()}`,
        eventId,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phone,
        createdAt: new Date().toISOString(),
      };
    }
    await simulateLatency();
    const registration: EventRegistration = {
      id: `evr_${Date.now()}`,
      eventId,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone?.trim(),
      createdAt: new Date().toISOString(),
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      eventRegistrations: [registration, ...db.eventRegistrations],
      events: db.events.map((evt) =>
        evt.id === eventId
          ? { ...evt, registrations: evt.registrations + 1 }
          : evt
      ),
    }));
    return registration;
  },
};

export const contentService = {
  async listArticles(
    params: ListParams & { status?: Article["status"] } = {}
  ) {
    await simulateLatency();
    let items = [...useDemoStore.getState().db.articles];
    if (params.status) {
      items = items.filter((a) => a.status === params.status);
    }
    return paginateList(items, params);
  },
  async subscribeNewsletter(email: string): Promise<NewsletterSubscriber> {
    if (!siteConfig.demoMode) {
      const normalized = email.trim().toLowerCase();
      await livePublicApi.subscribeNewsletter(normalized);
      return {
        id: `subsc_${Date.now()}`,
        email: normalized,
        subscribedAt: new Date().toISOString(),
        status: "subscribed",
      };
    }
    await simulateLatency();
    const normalized = email.trim().toLowerCase();
    const existing = useDemoStore
      .getState()
      .db.newsletterSubscribers.find((s) => s.email.toLowerCase() === normalized);
    if (existing) {
      useDemoStore.getState().updateDb((db) => ({
        ...db,
        newsletterSubscribers: db.newsletterSubscribers.map((s) =>
          s.id === existing.id ? { ...s, status: "subscribed" } : s
        ),
      }));
      return { ...existing, status: "subscribed" };
    }
    const created: NewsletterSubscriber = {
      id: `subsc_${Date.now()}`,
      email: normalized,
      subscribedAt: new Date().toISOString(),
      status: "subscribed",
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      newsletterSubscribers: [created, ...db.newsletterSubscribers],
    }));
    return created;
  },
  async submitContactMessage(
    input: Omit<ContactMessage, "id" | "status" | "createdAt">
  ): Promise<ContactMessage> {
    if (!siteConfig.demoMode) {
      const phone = input.phone?.trim();
      await livePublicApi.submitContact({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        ...(phone ? { phone } : {}),
        subject: input.subject.trim(),
        message: input.message.trim(),
        topic: input.topic,
      });
      return {
        ...input,
        id: `ctm_${Date.now()}`,
        status: "new",
        createdAt: new Date().toISOString(),
      };
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let createdRecord: ContactMessage | null = null;

    useDemoStore.getState().updateDb((db) => {
      const activeAdmins = db.users.filter(
        (u) => u.role === "admin" && u.status === "active"
      );
      const primaryAdmin = activeAdmins[0];

      const record: ContactMessage = {
        ...input,
        id: `ctm_${Date.now()}`,
        status: "new",
        assignedTo: primaryAdmin?.id,
        createdAt: nowIso,
      };
      createdRecord = record;

      const adminNotifications: Notification[] = activeAdmins.map(
        (admin, idx) => ({
          id: `ntf_msg_${Date.now()}_${idx}`,
          userId: admin.id,
          category: "Message",
          title: `New Contact Message: ${record.subject}`,
          body: `From ${record.name} (${record.topic}): ${record.message.slice(0, 120)}`,
          createdAt: nowIso,
          read: false,
          link: "/admin/messages",
        })
      );

      return {
        ...db,
        contactMessages: [record, ...db.contactMessages],
        notifications: [...adminNotifications, ...db.notifications],
        auditLogs: [
          {
            id: `aud_msg_${Date.now()}`,
            userId: primaryAdmin?.id ?? "usr_visitor",
            action: "create",
            module: "messages",
            timestamp: nowIso,
            description: `Contact inquiry received from ${record.name} (${record.email}) — ${record.topic}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });

    if (!createdRecord) {
      throw new Error("Could not submit contact message.");
    }
    return createdRecord;
  },
};

export const usersService = {
  async list(params: ListParams = {}) {
    await simulateLatency();
    let items = [...useDemoStore.getState().db.users];
    if (params.search) {
      const q = params.search.toLowerCase();
      items = items.filter(
        (u) =>
          u.firstName.toLowerCase().includes(q) ||
          u.lastName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      );
    }
    return paginateList(items, params);
  },
  async updateProfile(userId: string, patch: Partial<User>): Promise<User> {
    await simulateLatency();
    let updated: User | null = null;
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      users: db.users.map((u) => {
        if (u.id !== userId) return u;
        updated = { ...u, ...patch };
        return updated;
      }),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId,
          action: "edit",
          module: "users",
          timestamp: new Date().toISOString(),
          description: `Updated user profile details for ${userId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
    if (!updated) throw new Error("User not found.");
    return updated;
  },
};

export const notificationsService = {
  async listForUser(userId: string): Promise<Notification[]> {
    await simulateLatency();
    return useDemoStore
      .getState()
      .db.notifications.filter((n) => n.userId === userId);
  },
  async markRead(notificationId: string): Promise<void> {
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      notifications: db.notifications.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      ),
    }));
  },
  async markAllRead(userId: string): Promise<void> {
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      notifications: db.notifications.map((n) =>
        n.userId === userId ? { ...n, read: true } : n
      ),
    }));
  },
};

export const auditService = {
  async list(params: ListParams = {}) {
    await simulateLatency();
    const items = [...useDemoStore.getState().db.auditLogs];
    return paginateList(items, params);
  },
  /**
   * Records that a minor's hidden details are being opened. Await this before
   * showing them: if the record cannot be saved, it throws.
   */
  async recordMinorReveal(input: {
    userId: string;
    target: { applicationId: string } | { participantId: string };
    description: string;
  }): Promise<void> {
    if (!siteConfig.demoMode) {
      await liveApplicationsApi.recordMinorDataAccess(input.target);
      return;
    }
    auditService.log({
      userId: input.userId,
      action: "reveal_minor_data",
      module: "applicationId" in input.target ? "applications" : "participants",
      description: input.description,
      status: "success",
    });
  },
  log(entry: Omit<AuditLog, "id" | "timestamp">): void {
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      auditLogs: [
        {
          ...entry,
          id: `aud_${Date.now()}`,
          timestamp: new Date().toISOString(),
        },
        ...db.auditLogs,
      ],
    }));
  },
};
