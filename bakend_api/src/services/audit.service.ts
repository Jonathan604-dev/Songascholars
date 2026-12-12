// Phase 9: Append-only immutable audit logging service (ZERO update or delete operations).
import { getPool, type QueryExecutor } from "../config/database.js";

export interface AuditLogInput {
  userId?: string | null;
  action: string;
  module: string;
  targetId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  description: string;
  status?: "success" | "failed";
  metadata?: Record<string, unknown>;
}

let customExecutor: QueryExecutor | null = null;

export function setAuditExecutor(executor: QueryExecutor | null): void {
  customExecutor = executor;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  const db = customExecutor ?? getPool();
  await db.query(
    `
      INSERT INTO audit_logs (
        user_id, action, module, target_id, ip_address, user_agent, description, status, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
    `,
    [
      input.userId ?? null,
      input.action,
      input.module,
      input.targetId ?? null,
      input.ipAddress ?? null,
      input.userAgent ?? null,
      input.description,
      input.status ?? "success",
      input.metadata ? JSON.stringify(input.metadata) : null,
    ]
  );
}

export const auditService = {
  writeAuditLog,
  setAuditExecutor,
};
