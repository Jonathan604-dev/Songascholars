import { mockApplicationsService } from "./applications.service";
import { mockAuthService } from "./auth.service";
import { learningService } from "./learning.service";
import { useDemoStore } from "@/lib/store/demo-store";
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
  Product,
  Program,
  Sale,
  Transaction,
  User,
} from "@/types";

export const authService = mockAuthService;
export const applicationsService = mockApplicationsService;
export { learningService };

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
    await simulateLatency();
    const record: ContactMessage = {
      ...input,
      id: `ctm_${Date.now()}`,
      status: "new",
      createdAt: new Date().toISOString(),
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      contactMessages: [record, ...db.contactMessages],
    }));
    return record;
  },
};

export const financeService = {
  async listTransactions(params: ListParams = {}) {
    await simulateLatency();
    const items = [...useDemoStore.getState().db.transactions];
    return paginateList(items, params);
  },
  async listProducts(): Promise<Product[]> {
    await simulateLatency();
    return useDemoStore.getState().db.products;
  },
  async recordSale(input: Omit<Sale, "id">): Promise<Sale> {
    await simulateLatency();
    const sale: Sale = { ...input, id: `sal_${Date.now()}` };
    useDemoStore.getState().updateDb((db) => {
      const products = db.products.map((p) => {
        if (p.id !== input.productId) return p;
        const nextStock = Math.max(0, p.stock - input.quantity);
        return {
          ...p,
          stock: nextStock,
          status: nextStock === 0 ? ("out_of_stock" as const) : p.status,
        };
      });
      const incomeTxn: Transaction = {
        id: `txn_${Date.now()}`,
        type: "income",
        category: "Scrunchies Sales",
        amountRwf: input.quantity * input.unitPriceRwf,
        date: input.date,
        programId: "prg_girls_initiative",
        description: `Demo scrunchie sale (${input.channel})`,
        attachments: [],
        recordedBy: useDemoStore.getState().session?.userId ?? "usr_demo_finance",
        isDemo: true,
      };
      return {
        ...db,
        products,
        sales: [sale, ...db.sales],
        transactions: [incomeTxn, ...db.transactions],
      };
    });
    return sale;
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
