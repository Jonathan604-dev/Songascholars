// Normalizes staff (CMS, finance, admin) API rows into the frontend domain
// types. Backend list endpoints return raw snake_case rows; every normalizer
// also accepts camelCase so already-normalized data passes through unchanged.
import type {
  AuditLog,
  Budget,
  ContactMessage,
  MediaItem,
  NewsletterSubscriber,
  PermissionMatrix,
  ProgramEvaluation,
  RoleKey,
  Sale,
  Testimonial,
  Transaction,
  User,
} from "@/types";
import type { PlatformDemoSettings } from "@/lib/types/live-database";
import { pick, str, type Row } from "./public-normalizers";

const optStr = (v: unknown): string | undefined => {
  const s = str(v);
  return s ? s : undefined;
};
const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const bool = (v: unknown): boolean => v === true || v === "true";
const dateOnly = (v: unknown): string => str(v).slice(0, 10);
const strArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined).map(String) : [];

function parseJsonArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function normalizeStaffUser(row: Row): User {
  const assigned = pick(row, "assignedProgramIds", "assigned_program_ids");
  return {
    id: str(row.id),
    firstName: str(pick(row, "firstName", "first_name")),
    lastName: str(pick(row, "lastName", "last_name")),
    email: str(row.email),
    phone: optStr(row.phone),
    country: str(row.country, "Rwanda"),
    role: str(row.role) as RoleKey,
    status: str(row.status, "active") as User["status"],
    isDemo: true,
    createdAt: str(pick(row, "createdAt", "created_at")),
    lastLoginAt: optStr(pick(row, "lastLoginAt", "last_login_at")),
    ...(assigned !== undefined ? { assignedProgramIds: strArray(parseJsonArray(assigned)) } : {}),
  };
}

export function normalizeTestimonial(row: Row): Testimonial {
  return {
    id: str(row.id),
    personName: str(pick(row, "personName", "person_name")),
    role: optStr(row.role),
    quote: str(row.quote),
    programId: optStr(pick(row, "programId", "program_id")),
    consentRecorded: bool(pick(row, "consentRecorded", "consent_recorded")),
    verified: bool(row.verified),
    isMinor: bool(pick(row, "isMinor", "is_minor")),
    status: str(row.status, "pending") as Testimonial["status"],
  };
}

export function normalizeContactMessage(row: Row): ContactMessage {
  return {
    id: str(row.id),
    name: str(row.name),
    email: str(row.email),
    phone: optStr(row.phone),
    subject: str(row.subject),
    message: str(row.message),
    topic: str(row.topic, "General") as ContactMessage["topic"],
    status: str(row.status, "new") as ContactMessage["status"],
    createdAt: str(pick(row, "createdAt", "created_at")),
    assignedTo: optStr(pick(row, "assignedTo", "assigned_to")),
    internalNotes: optStr(pick(row, "internalNotes", "internal_notes")),
  };
}

export function normalizeSubscriber(row: Row): NewsletterSubscriber {
  return {
    id: str(row.id),
    email: str(row.email),
    subscribedAt: str(
      pick(row, "subscribedAt", "consent_recorded_at") ?? row.created_at
    ),
    status: str(row.status, "subscribed") as NewsletterSubscriber["status"],
  };
}

export function normalizeMediaItem(row: Row): MediaItem {
  return {
    id: str(row.id),
    fileName: str(pick(row, "fileName", "file_name")),
    url: str(row.url),
    alt: str(row.alt),
    category: str(row.category),
    sizeBytes: num(pick(row, "sizeBytes", "size_bytes")),
    uploadedAt: str(pick(row, "uploadedAt", "uploaded_at")),
    source: str(row.source, "songa") as MediaItem["source"],
    attribution: optStr(row.attribution),
  };
}

export function normalizeTransaction(row: Row): Transaction {
  return {
    id: str(row.id),
    type: str(row.type) as Transaction["type"],
    category: str(row.category),
    amountRwf: num(pick(row, "amountRwf", "amount_rwf")),
    date: dateOnly(row.date),
    programId: optStr(pick(row, "programId", "program_id")),
    reference: optStr(row.reference),
    payeeOrSource: optStr(pick(row, "payeeOrSource", "payee_or_source")),
    approvalStatus: str(
      pick(row, "approvalStatus", "approval_status"),
      "pending"
    ) as Transaction["approvalStatus"],
    description: str(row.description),
    attachments: Array.isArray(row.attachments)
      ? (row.attachments as Transaction["attachments"])
      : [],
    recordedBy: str(pick(row, "recordedBy", "recorded_by")),
    isDemo: true,
  };
}

export function normalizeBudget(row: Row): Budget {
  return {
    id: str(row.id),
    programId: str(pick(row, "programId", "program_id")),
    year: num(row.year),
    allocatedRwf: num(pick(row, "allocatedRwf", "allocated_rwf")),
  };
}

export function normalizeSale(row: Row): Sale {
  return {
    id: str(row.id),
    productId: str(pick(row, "productId", "product_id")),
    quantity: num(row.quantity),
    unitPriceRwf: num(pick(row, "unitPriceRwf", "unit_price_rwf")),
    date: dateOnly(row.date),
    channel: str(row.channel, "Direct") as Sale["channel"],
  };
}

export function normalizeAuditLog(row: Row): AuditLog {
  return {
    id: str(row.id),
    userId: str(pick(row, "userId", "user_id")),
    action: str(row.action),
    module: str(row.module),
    timestamp: str(pick(row, "timestamp", "created_at")),
    description: str(row.description),
    status: str(row.status, "success") as AuditLog["status"],
  };
}

export function normalizeEvaluation(row: Row): ProgramEvaluation {
  const indicators = parseJsonArray(row.indicators).map((i) => {
    const r = (i ?? {}) as Row;
    return {
      name: str(r.name),
      target: str(r.target),
      currentDemoValue: str(pick(r, "currentDemoValue", "current_value")),
    };
  });
  return {
    id: str(row.id),
    programId: str(pick(row, "programId", "program_id")),
    activityId: optStr(pick(row, "activityId", "activity_id")),
    objectives: strArray(parseJsonArray(row.objectives)),
    expectedOutcomes: strArray(
      parseJsonArray(pick(row, "expectedOutcomes", "expected_outcomes"))
    ),
    indicators,
    notes: str(row.notes),
    recommendations: str(row.recommendations),
    status: str(row.status, "draft") as ProgramEvaluation["status"],
    updatedAt: str(pick(row, "updatedAt", "updated_at")),
  };
}

export function normalizePlatformSettings(
  row: Row | null | undefined,
  fallback: PlatformDemoSettings
): PlatformDemoSettings {
  if (!row) return fallback;
  return {
    coordinatorsCanApproveApplications: bool(
      pick(row, "coordinatorsCanApproveApplications", "coordinators_can_approve_applications")
    ),
    organizationContactEmail: str(
      pick(row, "organizationContactEmail", "organization_contact_email"),
      fallback.organizationContactEmail
    ),
    defaultPageSize: num(pick(row, "defaultPageSize", "default_page_size"), fallback.defaultPageSize),
    applicationReminderDays: num(
      pick(row, "applicationReminderDays", "application_reminder_days"),
      fallback.applicationReminderDays
    ),
    passwordMinLength: num(
      pick(row, "passwordMinLength", "password_min_length"),
      fallback.passwordMinLength
    ),
    sessionLengthDays: num(
      pick(row, "sessionLengthDays", "session_length_days"),
      fallback.sessionLengthDays
    ),
    lockoutAttempts: num(pick(row, "lockoutAttempts", "lockout_attempts"), fallback.lockoutAttempts),
  };
}

/** Builds the role → module → rule matrix from `role_permissions` rows. */
export function rowsToPermissionMatrix(
  rows: Row[],
  fallback: PermissionMatrix
): PermissionMatrix {
  if (rows.length === 0) return fallback;
  const matrix = Object.fromEntries(
    Object.keys(fallback).map((role) => [role, {}])
  ) as PermissionMatrix;
  for (const row of rows) {
    const role = str(row.role) as RoleKey;
    if (!matrix[role]) matrix[role] = {};
    (matrix[role] as Record<string, unknown>)[str(row.module)] = {
      actions: strArray(row.actions),
      scope: str(row.scope, "own"),
    };
  }
  return matrix;
}

/** Flattens a matrix into the entries the PUT /admin/roles/matrix endpoint expects. */
export function permissionMatrixToEntries(matrix: Partial<PermissionMatrix>) {
  const entries: Array<{ role: string; module: string; actions: string[]; scope: string }> = [];
  for (const [role, modules] of Object.entries(matrix)) {
    for (const [module, rule] of Object.entries(modules ?? {})) {
      if (!rule) continue;
      entries.push({ role, module, actions: [...rule.actions], scope: rule.scope });
    }
  }
  return entries;
}
