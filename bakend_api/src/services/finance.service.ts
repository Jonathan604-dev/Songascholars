// Phase 8: Finance RWF ledger, 80%/100% budget alerts & atomic Girls' Scrunchies sales service.
import crypto from "node:crypto";
import {
  getPool,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ConflictError, NotFoundError } from "../utils/errors.js";
import { cacheService } from "./cache.service.js";
import { realtimeService } from "./realtime.service.js";

export interface FinanceServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

let customDeps: FinanceServiceDeps | null = null;

export function setFinanceServiceDeps(deps: FinanceServiceDeps | null): void {
  customDeps = deps;
}

function getDeps(): FinanceServiceDeps {
  if (customDeps) return customDeps;
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(client)),
  };
}

export interface BudgetAlertResult {
  programId: string;
  year: number;
  allocatedRwf: number;
  spentRwf: number;
  utilizationPercent: number;
  level: "warning_80" | "exceeded_100";
}

async function evaluateBudgetThresholds(
  tx: QueryExecutor,
  programId: string,
  isoDate: string
): Promise<BudgetAlertResult | null> {
  const year = Number(isoDate.slice(0, 4)) || new Date().getUTCFullYear();
  const budgetRes = await tx.query<{ allocated_rwf: string | number }>(
    "SELECT allocated_rwf FROM budgets WHERE program_id = $1 AND year = $2",
    [programId, year]
  );
  const budgetRow = budgetRes.rows[0];
  if (!budgetRow) return null;

  const allocatedRwf = Number(budgetRow.allocated_rwf);
  if (allocatedRwf <= 0) return null;

  const spentRes = await tx.query<{ total_spent: string | number }>(
    `
      SELECT COALESCE(SUM(amount_rwf), 0)::bigint AS total_spent
      FROM transactions
      WHERE program_id = $1
        AND type = 'expense'
        AND approval_status = 'approved'
        AND EXTRACT(YEAR FROM date) = $2
    `,
    [programId, year]
  );
  const spentRwf = Number(spentRes.rows[0]?.total_spent ?? 0);
  const utilizationPercent = Math.round((spentRwf / allocatedRwf) * 100);

  if (utilizationPercent < 80) return null;

  const level: "warning_80" | "exceeded_100" =
    utilizationPercent >= 100 ? "exceeded_100" : "warning_80";

  const alert: BudgetAlertResult = {
    programId,
    year,
    allocatedRwf,
    spentRwf,
    utilizationPercent,
    level,
  };

  realtimeService.emitToRooms(
    ["role:finance", "role:manager", "role:admin"],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      category: "Finance",
      title:
        level === "exceeded_100"
          ? `Budget exceeded (${utilizationPercent}%)`
          : `Budget warning (${utilizationPercent}%)`,
      ...alert,
    }
  );

  return alert;
}

export async function getFinanceOverview() {
  const { query } = getDeps();
  const totalsRes = await query<{
    total_income_rwf: string | number;
    total_expense_rwf: string | number;
  }>(
    `
      SELECT
        COALESCE(SUM(amount_rwf) FILTER (WHERE type = 'income' AND approval_status = 'approved'), 0)::bigint AS total_income_rwf,
        COALESCE(SUM(amount_rwf) FILTER (WHERE type = 'expense' AND approval_status = 'approved'), 0)::bigint AS total_expense_rwf
      FROM transactions
    `
  );
  const totalIncomeRwf = Number(totalsRes.rows[0]?.total_income_rwf ?? 0);
  const totalExpenseRwf = Number(totalsRes.rows[0]?.total_expense_rwf ?? 0);

  return {
    currency: "RWF",
    totalIncomeRwf,
    totalExpenseRwf,
    netBalanceRwf: totalIncomeRwf - totalExpenseRwf,
  };
}

export async function listTransactions() {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT t.*,
             COALESCE(
               (SELECT json_agg(json_build_object(
                         'id', d.id, 'ownerId', d.owner_id, 'name', d.file_name,
                         'sizeBytes', d.size_bytes, 'mimeType', d.mime_type,
                         'category', d.category, 'uploadStatus', d.upload_status,
                         'uploadedAt', d.created_at) ORDER BY d.created_at)
                FROM uploaded_documents d
                WHERE d.transaction_id = t.id AND d.upload_status = 'uploaded'),
               '[]'::json
             ) AS attachments
      FROM transactions t
      ORDER BY t.date DESC, t.created_at DESC
      LIMIT 300
    `
  );
  return res.rows;
}

export async function createTransaction(
  user: AuthenticatedRequestUser,
  input: {
    type: "income" | "expense";
    category: string;
    amountRwf: number;
    date: string;
    programId?: string;
    reference?: string;
    payeeOrSource?: string;
    approvalStatus?: "pending" | "approved";
    description: string;
  }
) {
  const { transaction } = getDeps();
  const reference =
    input.reference ??
    `TXN-${input.date.slice(0, 4)}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const approvalStatus =
    input.approvalStatus ?? (input.type === "income" ? "approved" : "pending");

  const result = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `
        INSERT INTO transactions (
          type, category, amount_rwf, date, program_id, reference,
          payee_or_source, approval_status, description, recorded_by, approved_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *
      `,
      [
        input.type,
        input.category,
        input.amountRwf,
        input.date,
        input.programId ?? null,
        reference,
        input.payeeOrSource ?? null,
        approvalStatus,
        input.description,
        user.id,
        approvalStatus === "approved" ? user.id : null,
      ]
    );

    let budgetAlert: BudgetAlertResult | null = null;
    if (
      input.type === "expense" &&
      approvalStatus === "approved" &&
      input.programId
    ) {
      budgetAlert = await evaluateBudgetThresholds(
        tx,
        input.programId,
        input.date
      );
    }

    return {
      transaction: res.rows[0],
      budgetAlert,
    };
  });

  realtimeService.broadcastInvalidation({
    rooms: ["role:finance", "role:manager", "role:admin"],
    entity: "finance",
    scope: "role",
    domainEvent: SOCKET_EVENTS.FINANCE_UPDATED,
  });

  return result;
}

export async function updateTransaction(
  user: AuthenticatedRequestUser,
  transactionId: string,
  patch: {
    category?: string;
    approvalStatus?: "pending" | "approved";
    description?: string;
  }
) {
  const { transaction } = getDeps();

  const result = await transaction(async (tx) => {
    const res = await tx.query<{
      id: string;
      type: string;
      program_id: string | null;
      date: string | Date;
      approval_status: string;
    }>(
      `
        UPDATE transactions
        SET category = COALESCE($1, category),
            approval_status = COALESCE($2, approval_status),
            description = COALESCE($3, description),
            approved_by = CASE WHEN $2 = 'approved' THEN $4 ELSE approved_by END,
            updated_at = NOW()
        WHERE id = $5
        RETURNING *
      `,
      [
        patch.category ?? null,
        patch.approvalStatus ?? null,
        patch.description ?? null,
        user.id,
        transactionId,
      ]
    );

    const row = res.rows[0];
    if (!row) throw new NotFoundError("Transaction not found");

    let budgetAlert: BudgetAlertResult | null = null;
    if (
      row.type === "expense" &&
      row.approval_status === "approved" &&
      row.program_id
    ) {
      const isoDate =
        row.date instanceof Date
          ? row.date.toISOString().slice(0, 10)
          : String(row.date).slice(0, 10);
      budgetAlert = await evaluateBudgetThresholds(tx, row.program_id, isoDate);
    }

    return { transaction: row, budgetAlert };
  });

  realtimeService.broadcastInvalidation({
    rooms: ["role:finance", "role:manager", "role:admin"],
    entity: "finance",
    scope: "role",
    ids: [transactionId],
    domainEvent: SOCKET_EVENTS.FINANCE_UPDATED,
  });

  return result;
}

/** Links a file the user has just uploaded to a transaction. */
export async function attachReceipt(
  user: AuthenticatedRequestUser,
  transactionId: string,
  input: { documentId: string; category?: "Receipt" | "Report" | "Other" }
) {
  const { transaction } = getDeps();
  await transaction(async (tx) => {
    const found = await tx.query("SELECT id FROM transactions WHERE id = $1", [transactionId]);
    if (!found.rows[0]) throw new NotFoundError("Transaction not found");
    // Only the user's own finished upload, and never a file already used somewhere else.
    const linked = await tx.query(
      `
        UPDATE uploaded_documents
        SET transaction_id = $1, category = COALESCE($2, category)
        WHERE id = $3 AND owner_id = $4 AND upload_status = 'uploaded'
          AND application_id IS NULL AND submission_id IS NULL
          AND (transaction_id IS NULL OR transaction_id = $1)
        RETURNING id
      `,
      [transactionId, input.category ?? null, input.documentId, user.id]
    );
    if (!linked.rows[0]) {
      throw new ConflictError("This file cannot be added. Please upload it again.");
    }
    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'receipt_attached', 'finance', $2, 'Attached a file to a transaction', 'success')
      `,
      [user.id, transactionId]
    );
  });

  realtimeService.broadcastInvalidation({
    rooms: ["role:finance", "role:manager", "role:admin"],
    entity: "finance",
    scope: "role",
    ids: [transactionId],
    domainEvent: SOCKET_EVENTS.FINANCE_UPDATED,
  });
  return { attached: true };
}

/** Managers and coordinators only get the budgets of their own programs. */
export async function listBudgets(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  const ownOnly = user.role === "manager" || user.role === "coordinator";
  const res = await query(
    `SELECT * FROM budgets WHERE (NOT $1::boolean OR program_id = ANY($2::uuid[]))
     ORDER BY year DESC, program_id ASC`,
    [ownOnly, user.assignedProgramIds]
  );
  return res.rows;
}

export async function upsertBudget(input: {
  programId: string;
  year: number;
  allocatedRwf: number;
}) {
  const { query } = getDeps();
  const res = await query(
    `
      INSERT INTO budgets (program_id, year, allocated_rwf)
      VALUES ($1, $2, $3)
      ON CONFLICT (program_id, year) DO UPDATE
      SET allocated_rwf = EXCLUDED.allocated_rwf,
          updated_at = NOW()
      RETURNING *
    `,
    [input.programId, input.year, input.allocatedRwf]
  );

  realtimeService.broadcastInvalidation({
    rooms: ["role:finance", "role:manager", "role:admin"],
    entity: "finance",
    scope: "role",
    domainEvent: SOCKET_EVENTS.FINANCE_UPDATED,
  });

  return res.rows[0];
}

// --- Girls' Scrunchies Products & Atomic Sales ---
export async function listProducts() {
  const { query } = getDeps();
  const res = await query("SELECT * FROM products ORDER BY name ASC");
  return res.rows;
}

export async function createProduct(input: {
  name: string;
  colour: string;
  priceRwf: number;
  stock: number;
  status?: "available" | "out_of_stock";
  mediaId?: string;
}) {
  const { query } = getDeps();
  const status = input.stock === 0 ? "out_of_stock" : input.status ?? "available";
  const res = await query(
    `
      INSERT INTO products (name, colour, price_rwf, stock, status, media_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `,
    [input.name, input.colour, input.priceRwf, input.stock, status, input.mediaId ?? null]
  );
  cacheService.invalidatePrefix("public:shop:");
  return res.rows[0];
}

export async function updateProduct(
  productId: string,
  patch: Record<string, unknown>
) {
  const { query } = getDeps();
  const res = await query(
    `
      UPDATE products
      SET name = COALESCE($1, name),
          colour = COALESCE($2, colour),
          price_rwf = COALESCE($3, price_rwf),
          stock = COALESCE($4, stock),
          status = COALESCE($5, status),
          media_id = COALESCE($6, media_id),
          updated_at = NOW()
      WHERE id = $7
      RETURNING *
    `,
    [
      patch.name ?? null,
      patch.colour ?? null,
      patch.priceRwf ?? null,
      patch.stock ?? null,
      patch.status ?? null,
      patch.mediaId ?? null,
      productId,
    ]
  );
  if (res.rows.length === 0) throw new NotFoundError("Product not found");
  cacheService.invalidatePrefix("public:shop:");
  return res.rows[0];
}

export async function listSales() {
  const { query } = getDeps();
  const res = await query(
    "SELECT * FROM sales ORDER BY date DESC, created_at DESC LIMIT 300"
  );
  return res.rows;
}

/**
 * ATOMIC GIRLS' SCRUNCHIES SALE TRANSACTION:
 * 1. Row-locks product (`FOR UPDATE`) to prevent overselling under concurrency
 * 2. Decrements stock & auto-flips status -> 'out_of_stock' when stock reaches 0
 * 3. Inserts `sales` row
 * 4. Automatically creates linked `income` transaction (`category = 'Scrunchies Sales'`)
 * 5. Invalidates public shop cache & broadcasts `finance:updated` + `shop` invalidation
 */
export async function recordScrunchieSale(
  user: AuthenticatedRequestUser,
  input: {
    productId: string;
    quantity: number;
    unitPriceRwf?: number;
    date: string;
    channel: "Event" | "Direct" | "Online enquiry";
  }
) {
  const { transaction } = getDeps();

  const result = await transaction(async (tx) => {
    const prodRes = await tx.query<{
      id: string;
      name: string;
      price_rwf: number;
      stock: number;
    }>(
      "SELECT id, name, price_rwf, stock FROM products WHERE id = $1 FOR UPDATE",
      [input.productId]
    );
    const product = prodRes.rows[0];
    if (!product) throw new NotFoundError("Scrunchie product not found");

    const currentStock = Number(product.stock);
    if (currentStock < input.quantity) {
      throw new ConflictError(
        `Insufficient stock: requested ${input.quantity}, available ${currentStock}`
      );
    }

    const nextStock = currentStock - input.quantity;
    const nextStatus = nextStock === 0 ? "out_of_stock" : "available";
    const unitPriceRwf = input.unitPriceRwf ?? Number(product.price_rwf);
    const totalRwf = unitPriceRwf * input.quantity;

    await tx.query(
      `
        UPDATE products
        SET stock = $1, status = $2, updated_at = NOW()
        WHERE id = $3
      `,
      [nextStock, nextStatus, product.id]
    );

    const saleRes = await tx.query<{ id: string }>(
      `
        INSERT INTO sales (product_id, quantity, unit_price_rwf, date, channel, recorded_by)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `,
      [product.id, input.quantity, unitPriceRwf, input.date, input.channel, user.id]
    );

    const txnRef = `SCR-${input.date.slice(0, 4)}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const txnRes = await tx.query<{ id: string }>(
      `
        INSERT INTO transactions (
          type, category, amount_rwf, date, reference, payee_or_source,
          approval_status, description, recorded_by, approved_by
        )
        VALUES ('income', 'Scrunchies Sales', $1, $2, $3, $4, 'approved', $5, $6, $6)
        RETURNING id, reference, amount_rwf
      `,
      [
        totalRwf,
        input.date,
        txnRef,
        input.channel,
        `Girls' Scrunchies sale: ${input.quantity} x ${product.name}`,
        user.id,
      ]
    );

    return {
      sale: saleRes.rows[0],
      linkedTransaction: txnRes.rows[0],
      remainingStock: nextStock,
      productStatus: nextStatus,
      totalRwf,
    };
  });

  cacheService.invalidatePrefix("public:shop:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:finance", "role:content_editor", "role:admin"],
    entity: "finance",
    scope: "public",
    domainEvent: SOCKET_EVENTS.FINANCE_UPDATED,
  });

  return result;
}

export async function exportFinanceCsv(): Promise<string> {
  const rows = (await listTransactions()) as Array<Record<string, unknown>>;
  const header = "reference,date,type,category,amount_rwf,approval_status,description";
  const csvLines = rows.map((r) =>
    [
      r.reference,
      r.date,
      r.type,
      r.category,
      r.amount_rwf,
      r.approval_status,
      String(r.description ?? "").replace(/"/g, '""'),
    ]
      .map((cell) => `"${String(cell ?? "")}"`)
      .join(",")
  );
  return [header, ...csvLines].join("\r\n");
}
