// Live API calls used by the manager, content, finance, admin and super-admin
// portals. Lists are read with skipCache so staff always see fresh records.
import { apiFetch } from "./client";
import type { Row } from "./public-normalizers";

type Items = { items: Row[] };
type Body = Record<string, unknown>;

const get = <T = Items>(path: string, entity: string, userId: string) =>
  apiFetch<T>(path, { entity, userScope: userId, skipCache: true });
const send = <T = Row>(path: string, method: string, entity: string, body?: Body) =>
  apiFetch<T>(path, { method, entity, ...(body ? { body } : {}) });

export const liveStaffApi = {
  // --- CMS ---
  listArticles: (userId: string) => get("/cms/articles", "cms", userId),
  createArticle: (body: Body) => send("/cms/articles", "POST", "cms", body),
  updateArticle: (id: string, body: Body) => send(`/cms/articles/${id}`, "PATCH", "cms", body),
  deleteArticle: (id: string) => send(`/cms/articles/${id}`, "DELETE", "cms"),
  listEvents: (userId: string) => get("/cms/events", "cms", userId),
  createEvent: (body: Body) => send("/cms/events", "POST", "cms", body),
  updateEvent: (id: string, body: Body) => send(`/cms/events/${id}`, "PATCH", "cms", body),
  listTestimonials: (userId: string) => get("/cms/testimonials", "cms", userId),
  createTestimonial: (body: Body) => send("/cms/testimonials", "POST", "cms", body),
  updateTestimonial: (id: string, body: Body) =>
    send(`/cms/testimonials/${id}`, "PATCH", "cms", body),
  listSubscribers: (userId: string) => get("/cms/newsletter/subscribers", "cms", userId),
  unsubscribe: (id: string) =>
    send(`/cms/newsletter/subscribers/${id}/unsubscribe`, "PATCH", "cms"),
  sendCampaign: (body: Body) =>
    send<{ recipientCount: number }>("/cms/newsletter/campaigns/send", "POST", "cms", body),
  listMessages: (userId: string) => get("/cms/messages", "cms", userId),
  updateMessage: (id: string, body: Body) => send(`/cms/messages/${id}`, "PATCH", "cms", body),
  getPublicContent: (userId: string) =>
    get<{ content_json?: Row }>("/cms/public-content", "cms", userId),
  updatePublicContent: (contentJson: Body) =>
    send("/cms/public-content", "PATCH", "cms", { contentJson }),

  listMedia: (userId: string) => get("/media/library", "media", userId),
  deleteMedia: (id: string) => send(`/media/library/${id}`, "DELETE", "media"),

  // --- Finance ---
  listTransactions: (userId: string) => get("/finance/transactions", "finance", userId),
  createTransaction: (body: Body) => send("/finance/transactions", "POST", "finance", body),
  updateTransaction: (id: string, body: Body) =>
    send(`/finance/transactions/${id}`, "PATCH", "finance", body),
  attachReceipt: (id: string, body: Body) =>
    send(`/finance/transactions/${id}/documents`, "POST", "finance", body),
  listBudgets: (userId: string) => get("/finance/budgets", "finance", userId),
  upsertBudget: (body: Body) => send("/finance/budgets", "POST", "finance", body),
  listProducts: (userId: string) => get("/finance/products", "finance", userId),
  createProduct: (body: Body) => send("/finance/products", "POST", "finance", body),
  updateProduct: (id: string, body: Body) =>
    send(`/finance/products/${id}`, "PATCH", "finance", body),
  listSales: (userId: string) => get("/finance/sales", "finance", userId),
  recordSale: (body: Body) => send("/finance/sales", "POST", "finance", body),

  // --- Admin ---
  listUsers: (userId: string) => get("/admin/users", "users", userId),
  createUser: (body: Body) => send("/admin/users", "POST", "users", body),
  updateUser: (id: string, body: Body) => send(`/admin/users/${id}`, "PATCH", "users", body),
  listStaff: (userId: string) => get("/admin/staff", "users", userId),
  setStaffProgram: (staffId: string, programId: string, assign: boolean) =>
    send(`/admin/staff/${staffId}/programs/${programId}`, assign ? "PUT" : "DELETE", "users"),
  getRoleMatrix: (userId: string) => get("/admin/roles/matrix", "permissions", userId),
  updateRoleMatrix: (entries: unknown[]) =>
    send("/admin/roles/matrix", "PUT", "permissions", { entries }),
  getSettings: (userId: string) => get<Row | null>("/admin/settings", "settings", userId),
  updateSettings: (body: Body) => send("/admin/settings", "PATCH", "settings", body),
  listAuditLogs: (userId: string, page = 1) =>
    get<{ items: Row[] }>(`/admin/audit-logs?pageSize=100&page=${page}`, "audit", userId),

  // --- Programs (manager / admin) ---
  createProgram: (body: Body) => send("/programs", "POST", "programs", body),
  updateProgram: (id: string, body: Body) => send(`/programs/${id}`, "PATCH", "programs", body),
  createActivity: (body: Body) => send("/programs/activities", "POST", "programs", body),
  createCohort: (body: Body) => send("/programs/cohorts", "POST", "programs", body),
  updateActivityStatus: (id: string, body: Body) =>
    send(`/programs/activities/${id}/status`, "PATCH", "programs", body),
  listEvaluations: (userId: string) => get("/programs/evaluations", "programs", userId),
  createEvaluation: (body: Body) => send("/programs/evaluations", "POST", "programs", body),
  updateEvaluation: (id: string, body: Body) =>
    send(`/programs/evaluations/${id}`, "PATCH", "programs", body),
  createOpportunity: (body: Body) => send("/programs/opportunities", "POST", "programs", body),
  updateOpportunity: (id: string, body: Body) =>
    send(`/programs/opportunities/${id}`, "PATCH", "programs", body),
  toggleMentor: (body: Body) =>
    send("/programs/coordinator/mentors/assignment", "POST", "learning", body),
  updateEnrollment: (id: string, body: Body) =>
    send(`/programs/coordinator/enrollments/${id}`, "PATCH", "learning", body),
  listAnnouncements: (userId: string) => get("/learning/announcements", "learning", userId),
  createAnnouncement: (body: Body) => send("/learning/announcements", "POST", "learning", body),
  approveCertificate: (id: string) =>
    send(`/learning/certificates/${id}/approve`, "POST", "learning", {}),
  issueCertificate: (id: string) =>
    send(`/learning/certificates/${id}/issue`, "POST", "learning", {}),
};
