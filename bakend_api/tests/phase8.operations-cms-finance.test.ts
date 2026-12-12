import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { QueryExecutor } from "../src/config/database.js";
import { setAuthMiddlewareDeps } from "../src/middlewares/auth.middleware.js";
import { setRbacDeps } from "../src/middlewares/rbac.middleware.js";
import { setCmsServiceDeps } from "../src/services/cms.service.js";
import { setFinanceServiceDeps } from "../src/services/finance.service.js";
import { setProgramsServiceDeps } from "../src/services/programs.service.js";
import {
  setRealtimeObserver,
  type RealtimeEmittedEvent,
} from "../src/services/realtime.service.js";
import { SOCKET_EVENTS } from "../src/sockets/events.js";
import type { RoleKey } from "../src/types/index.js";
import { signAccessToken } from "../src/utils/jwt.js";

describe("Phase 8: Program Ops, CMS Testimonial Safeguarding, Budget Alerts & Atomic Scrunchies Sales", () => {
  const originalJwtSecret = process.env.JWT_ACCESS_SECRET;
  let server: http.Server | null = null;
  let baseUrl = "";

  const programId = crypto.randomUUID();
  const planned2027ActivityId = crypto.randomUUID();
  const scrunchieProductId = crypto.randomUUID();

  const users = new Map<
    string,
    { id: string; email: string; role: RoleKey; sessionId: string; assignedPrograms: string[] }
  >();
  const products = new Map<
    string,
    { id: string; name: string; price_rwf: number; stock: number; status: string }
  >();
  const transactions: Array<{
    id: string;
    type: string;
    category: string;
    amount_rwf: number;
    program_id: string | null;
    approval_status: string;
  }> = [];
  const emittedEvents: RealtimeEmittedEvent[] = [];

  function createUser(email: string, role: RoleKey, assignedPrograms: string[] = []) {
    const id = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    users.set(id, { id, email, role, sessionId, assignedPrograms });
    const token = signAccessToken({ sub: id, role, sid: sessionId });
    return { id, email, role, token };
  }

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = "phase8-test-jwt-access-secret-minimum-32-chars";
    users.clear();
    products.clear();
    transactions.length = 0;
    emittedEvents.length = 0;

    products.set(scrunchieProductId, {
      id: scrunchieProductId,
      name: "Songa Royal Blue Scrunchie",
      price_rwf: 2500,
      stock: 3,
      status: "available",
    });

    setRealtimeObserver((evt) => emittedEvents.push(evt));

    const query = async <T extends QueryResultRow = QueryResultRow>(
      text: string,
      params: readonly unknown[] = []
    ): Promise<QueryResult<T>> => {
      const sql = text.replace(/\s+/g, " ").trim();
      const ok = <R extends QueryResultRow>(rows: R[] = []): QueryResult<R> => ({
        rows,
        command: "SELECT",
        rowCount: rows.length,
        oid: 0,
        fields: [],
      });

      if (sql.includes("FROM user_sessions s INNER JOIN users u")) {
        const u = users.get(String(params[1]));
        if (!u || u.sessionId !== params[0]) return ok() as unknown as QueryResult<T>;
        return ok([
          {
            session_id: u.sessionId,
            user_id: u.id,
            email: u.email,
            role: u.role,
            status: "active",
            revoked_at: null,
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT program_id FROM program_staff_assignments")) {
        const u = users.get(String(params[0]));
        return ok((u?.assignedPrograms ?? []).map((pid) => ({ program_id: pid }))) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT role, module, actions, scope FROM role_permissions")) {
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM program_activities WHERE id = $1")) {
        if (params[0] === planned2027ActivityId) {
          return ok([
            {
              id: planned2027ActivityId,
              program_id: programId,
              status: "planned",
              planned_year: 2027,
            },
          ]) as unknown as QueryResult<T>;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE program_activities")) {
        return ok([{ id: params[2], status: params[0] }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO testimonials")) {
        return ok([
          {
            id: crypto.randomUUID(),
            person_name: params[0],
            status: params[7],
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO transactions")) {
        const isScrunchieIncome = sql.includes("'Scrunchies Sales'");
        const txn = isScrunchieIncome
          ? {
              id: crypto.randomUUID(),
              type: "income",
              category: "Scrunchies Sales",
              amount_rwf: Number(params[0]),
              program_id: null,
              approval_status: "approved",
              reference: String(params[2]),
            }
          : {
              id: crypto.randomUUID(),
              type: String(params[0]),
              category: String(params[1]),
              amount_rwf: Number(params[2]),
              program_id: (params[4] as string | null) ?? null,
              approval_status: String(params[7]),
              reference: String(params[5]),
            };
        transactions.push(txn);
        return ok([txn]) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT allocated_rwf FROM budgets WHERE program_id = $1")) {
        return ok([{ allocated_rwf: 1_000_000 }]) as unknown as QueryResult<T>;
      }

      if (sql.includes("COALESCE(SUM(amount_rwf), 0)::bigint AS total_spent")) {
        const total = transactions
          .filter(
            (t) =>
              t.program_id === params[0] &&
              t.type === "expense" &&
              t.approval_status === "approved"
          )
          .reduce((sum, t) => sum + t.amount_rwf, 0);
        return ok([{ total_spent: total }]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM products WHERE id = $1 FOR UPDATE")) {
        const p = products.get(String(params[0]));
        return ok(p ? [p] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE products SET stock = $1")) {
        const p = products.get(String(params[2]));
        if (p) {
          p.stock = Number(params[0]);
          p.status = String(params[1]);
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO sales")) {
        return ok([
          {
            id: crypto.randomUUID(),
            product_id: params[0],
            quantity: params[1],
            unit_price_rwf: params[2],
          },
        ]) as unknown as QueryResult<T>;
      }

      return ok() as unknown as QueryResult<T>;
    };

    const executor: QueryExecutor = { query };
    const txDeps = {
      query,
      transaction: async <T>(fn: (tx: QueryExecutor) => Promise<T>) => fn(executor),
    };

    setAuthMiddlewareDeps({ query });
    setRbacDeps({ query });
    setProgramsServiceDeps(txDeps);
    setCmsServiceDeps({ query });
    setFinanceServiceDeps(txDeps);

    const app = createApp({
      nodeEnv: "test",
      corsAllowedOrigins: "http://localhost:3000",
      cookieSecret: "phase8-test-cookie-secret-minimum-32-chars",
      enableHttpLogging: false,
      rateLimitMaxRequests: 1000,
    });

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    setAuthMiddlewareDeps(null);
    setRbacDeps(null);
    setProgramsServiceDeps(null);
    setCmsServiceDeps(null);
    setFinanceServiceDeps(null);
    setRealtimeObserver(null);
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_ACCESS_SECRET;
    } else {
      process.env.JWT_ACCESS_SECRET = originalJwtSecret;
    }
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      server = null;
    }
  });

  it("enforces HARD testimonial safeguarding gate (blocks minor/unconsented/unverified approval with 422)", async () => {
    const editor = createUser("editor@songa.org", "content_editor");

    // 1. Minor testimonial cannot be approved -> 422
    const minorRes = await fetch(`${baseUrl}/api/v1/cms/testimonials`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personName: "Minor Student",
        quote: "Great program!",
        isMinor: true,
        consentRecorded: true,
        verified: true,
        status: "approved",
      }),
    });
    expect(minorRes.status).toBe(422);

    // 2. Missing consent cannot be approved -> 422
    const noConsentRes = await fetch(`${baseUrl}/api/v1/cms/testimonials`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personName: "Adult Scholar",
        quote: "Great program!",
        isMinor: false,
        consentRecorded: false,
        verified: true,
        status: "approved",
      }),
    });
    expect(noConsentRes.status).toBe(422);

    // 3. Verified consented adult testimonial -> 201
    const okRes = await fetch(`${baseUrl}/api/v1/cms/testimonials`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personName: "Verified Adult Scholar",
        quote: "Songa prepared me to lead with clarity.",
        isMinor: false,
        consentRecorded: true,
        verified: true,
        status: "approved",
      }),
    });
    expect(okRes.status).toBe(201);
  });

  it("protects 2027 planned activity launch integrity (only Manager/Admin/SuperAdmin can activate)", async () => {
    const manager = createUser("mgr@songa.org", "manager", [programId]);
    const editor = createUser("editor@songa.org", "content_editor");

    // Content Editor has programs:edit in matrix, but CANNOT activate a 2027 planned course -> 403
    const editorBlocked = await fetch(
      `${baseUrl}/api/v1/programs/activities/${planned2027ActivityId}/status`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${editor.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "active" }),
      }
    );
    expect(editorBlocked.status).toBe(403);

    // Manager succeeds -> 200
    const mgrAllowed = await fetch(
      `${baseUrl}/api/v1/programs/activities/${planned2027ActivityId}/status`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${manager.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "active" }),
      }
    );
    expect(mgrAllowed.status).toBe(200);
  });

  it("triggers 80% warning and 100% exceeded budget utilization alerts automatically", async () => {
    const finance = createUser("finance@songa.org", "finance");

    // 850,000 / 1,000,000 = 85% -> warning_80
    const exp1 = await fetch(`${baseUrl}/api/v1/finance/transactions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${finance.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "expense",
        category: "Training Venue",
        amountRwf: 850_000,
        date: "2026-12-10",
        programId,
        approvalStatus: "approved",
        description: "Kigali bootcamp workshop venue",
      }),
    });
    expect(exp1.status).toBe(201);
    const exp1Json = (await exp1.json()) as {
      budgetAlert: { level: string; utilizationPercent: number };
    };
    expect(exp1Json.budgetAlert.level).toBe("warning_80");
    expect(exp1Json.budgetAlert.utilizationPercent).toBe(85);

    // +200,000 -> 1,050,000 / 1,000,000 = 105% -> exceeded_100
    const exp2 = await fetch(`${baseUrl}/api/v1/finance/transactions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${finance.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "expense",
        category: "Materials",
        amountRwf: 200_000,
        date: "2026-12-11",
        programId,
        approvalStatus: "approved",
        description: "Printed participant handbooks",
      }),
    });
    expect(exp2.status).toBe(201);
    const exp2Json = (await exp2.json()) as {
      budgetAlert: { level: string; utilizationPercent: number };
    };
    expect(exp2Json.budgetAlert.level).toBe("exceeded_100");
    expect(exp2Json.budgetAlert.utilizationPercent).toBe(105);
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.FINANCE_UPDATED)).toBe(true);
  });

  it("blocks scrunchie overselling (409), auto-flips out_of_stock at 0, and creates linked income transaction", async () => {
    const finance = createUser("finance@songa.org", "finance");

    // Requesting 4 when stock is 3 -> 409 Conflict
    const oversell = await fetch(`${baseUrl}/api/v1/finance/sales`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${finance.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        productId: scrunchieProductId,
        quantity: 4,
        date: "2026-12-12",
        channel: "Event",
      }),
    });
    expect(oversell.status).toBe(409);

    // Selling all 3 -> stock=0, status='out_of_stock', auto income txn of 7,500 RWF
    const validSale = await fetch(`${baseUrl}/api/v1/finance/sales`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${finance.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        productId: scrunchieProductId,
        quantity: 3,
        date: "2026-12-12",
        channel: "Event",
      }),
    });
    expect(validSale.status).toBe(201);
    const saleJson = (await validSale.json()) as {
      remainingStock: number;
      productStatus: string;
      totalRwf: number;
      linkedTransaction: { amount_rwf: number };
    };
    expect(saleJson.remainingStock).toBe(0);
    expect(saleJson.productStatus).toBe("out_of_stock");
    expect(saleJson.totalRwf).toBe(7500);
    expect(saleJson.linkedTransaction.amount_rwf).toBe(7500);
    expect(products.get(scrunchieProductId)?.status).toBe("out_of_stock");
    expect(
      transactions.some(
        (t) => t.type === "income" && t.category === "Scrunchies Sales" && t.amount_rwf === 7500
      )
    ).toBe(true);
  });
});
