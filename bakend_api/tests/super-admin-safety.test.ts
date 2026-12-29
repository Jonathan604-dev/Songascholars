import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { authenticate, setAuthMiddlewareDeps } from "../src/middlewares/auth.middleware.js";
import { createApiRateLimiter } from "../src/middlewares/rateLimit.middleware.js";
import { setAdminServiceDeps, updateUserByAdmin } from "../src/services/admin.service.js";
import { UnauthorizedError } from "../src/utils/errors.js";
import { signAccessToken } from "../src/utils/jwt.js";

type Person = { id: string; email: string; role: string; status: string };

/** Answers the few queries updateUserByAdmin makes, from a list of people. */
function useFakeUsers(people: Person[]) {
  const updates: unknown[][] = [];
  const query = async (sql: string, params: unknown[] = []) => {
    const text = sql.replace(/\s+/g, " ").trim();
    let rows: unknown[] = [];
    if (text.startsWith("SELECT id, role FROM users WHERE id")) {
      rows = people.filter((p) => p.id === params[0]);
    } else if (text.includes("role = 'super_admin' AND status = 'active'")) {
      expect(text).toContain("FOR UPDATE");
      rows = people.filter((p) => p.role === "super_admin" && p.status === "active");
    } else if (text.startsWith("SELECT id FROM users WHERE email")) {
      rows = people.filter((p) => p.email === params[0] && p.id !== params[1]);
    } else if (text.startsWith("UPDATE users")) {
      updates.push(params);
      rows = [{ id: params[4] }];
    }
    return { rows, rowCount: rows.length };
  };
  setAdminServiceDeps({
    query,
    transaction: async (work: (tx: { query: typeof query }) => unknown) => work({ query }),
  } as unknown as Parameters<typeof setAdminServiceDeps>[0]);
  return updates;
}

const person = (role: string, status = "active"): Person => {
  const id = crypto.randomUUID();
  return { id, email: `${id}@example.test`, role, status };
};
const as = (p: Person) => ({ id: p.id, role: p.role }) as Parameters<typeof updateUserByAdmin>[0];

describe("Songa can never lose its last super admin", () => {
  afterEach(() => setAdminServiceDeps(null));

  it("does not let people close their own account or change their own role", async () => {
    const me = person("super_admin");
    const updates = useFakeUsers([me, person("super_admin")]);
    await expect(updateUserByAdmin(as(me), me.id, { status: "deactivated" })).rejects.toThrow(/your own account/);
    await expect(updateUserByAdmin(as(me), me.id, { role: "admin" })).rejects.toThrow(/your own role/);
    expect(updates).toHaveLength(0);
    // Changing one's own name, with the same role sent along, still works.
    await updateUserByAdmin(as(me), me.id, { firstName: "Ann", role: "super_admin" });
    expect(updates).toHaveLength(1);
  });

  it("refuses to close or demote the only active super admin", async () => {
    const last = person("super_admin");
    const actor = person("super_admin", "deactivated"); // closed while still signed in
    const updates = useFakeUsers([last, actor]);
    await expect(updateUserByAdmin(as(actor), last.id, { status: "deactivated" })).rejects.toThrow(/only super admin/);
    await expect(updateUserByAdmin(as(actor), last.id, { role: "mentor" })).rejects.toThrow(/only super admin/);
    expect(updates).toHaveLength(0);
  });

  it("allows it when another active super admin stays", async () => {
    const me = person("super_admin");
    const other = person("super_admin");
    const updates = useFakeUsers([me, other]);
    await updateUserByAdmin(as(me), other.id, { role: "manager" });
    expect(updates).toHaveLength(1);
  });

  it("saves email, phone and country, and refuses an email that is already used", async () => {
    const me = person("super_admin");
    const mentor = person("mentor");
    const updates = useFakeUsers([me, mentor]);
    await expect(updateUserByAdmin(as(me), mentor.id, { email: me.email })).rejects.toThrow(/already uses this email/);
    await updateUserByAdmin(as(me), mentor.id, {
      email: " New@Example.test ",
      phone: "+250788000000",
      country: "Uganda",
    });
    expect(updates[0]?.slice(5)).toEqual(["new@example.test", "+250788000000", "Uganda"]);
  });
});

describe("Request limit", () => {
  beforeAll(() => {
    process.env.JWT_ACCESS_SECRET ??= "test-secret-that-is-long-enough-for-the-limit-check";
  });

  it("counts signed-in people one by one, so one person cannot block the whole office", async () => {
    const app = express();
    app.use(createApiRateLimiter({ windowMs: 60_000, max: 1 }));
    app.get("/", (_req, res) => void res.json({ ok: true }));
    const server = http.createServer(app).listen(0);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    const hit = async (token?: string) =>
      (await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })).status;
    const token = () =>
      signAccessToken({ sub: crypto.randomUUID(), role: "mentor", sid: crypto.randomUUID() });
    try {
      const busy = token();
      for (let i = 0; i < 4; i++) expect(await hit(busy)).toBe(200);
      expect(await hit(busy)).toBe(429);
      expect(await hit(token())).toBe(200);
      expect(await hit()).toBe(200);
      // A made-up token gets no extra requests: it counts as a visitor.
      expect(await hit("made-up")).toBe(429);
    } finally {
      server.close();
    }
  });
});

describe("when the database cannot be reached", () => {
  afterEach(() => setAuthMiddlewareDeps(null));

  it("does not let anyone in, and does not say they are signed out", async () => {
    setAuthMiddlewareDeps({
      query: async () => {
        throw new Error("connection refused");
      },
    });
    const token = signAccessToken({
      sub: crypto.randomUUID(),
      role: "admin",
      sid: crypto.randomUUID(),
    });
    const check = async (value: string) => {
      const req = { cookies: {}, header: () => `Bearer ${value}` } as unknown as Request;
      let error: unknown = "let in";
      await authenticate(req, {} as Response, ((err?: unknown) => {
        error = err;
      }) as NextFunction);
      return error;
    };
    const down = await check(token);
    expect(down).toBeInstanceOf(Error);
    expect(down).not.toBeInstanceOf(UnauthorizedError);
    expect(await check("not-a-token")).toBeInstanceOf(UnauthorizedError);
  });
});
