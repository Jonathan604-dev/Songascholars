// Live end-to-end smoke test against real Neon PostgreSQL + Express security pipeline.
import "dotenv/config";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../app.js";
import { disconnectDatabase } from "../config/database.js";
import { loadEnv } from "../config/env.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const app = createApp({
    nodeEnv: env.NODE_ENV,
    apiPrefix: env.API_PREFIX,
    corsAllowedOrigins: env.CORS_ALLOWED_ORIGINS,
    cookieSecret: env.COOKIE_SECRET,
    enableHttpLogging: false,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    // 1. Liveness probe
    const healthRes = await fetch(`${baseUrl}/health`);
    console.log("1. GET /health:", healthRes.status, await healthRes.json());

    // 2. Live Neon PostgreSQL readiness probe
    const readyRes = await fetch(`${baseUrl}/health/ready`);
    console.log("2. GET /health/ready:", readyRes.status, await readyRes.json());

    // 3. Public bootstrap + ETag 304
    const pub1 = await fetch(`${baseUrl}/api/v1/public/bootstrap`);
    const etag = pub1.headers.get("etag") ?? "";
    const pubJson = (await pub1.json()) as {
      programs: unknown[];
      publicContent: { faq: unknown[] };
    };
    const pub304 = await fetch(`${baseUrl}/api/v1/public/bootstrap`, {
      headers: { "If-None-Match": etag },
    });
    console.log("3. GET /public/bootstrap:", {
      status: pub1.status,
      programsCount: pubJson.programs.length,
      faqCount: pubJson.publicContent.faq.length,
      etag,
      conditional304: pub304.status,
    });

    // 4. Default-deny 401 on protected endpoint
    const unauth = await fetch(`${baseUrl}/api/v1/applications`);
    console.log("4. Unauthenticated GET /applications:", unauth.status);

    // 5. Live Super Admin Login (Argon2id + PostgreSQL user_sessions)
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        email: process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL,
        password: process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD,
      }),
    });
    const setCookies = loginRes.headers.getSetCookie?.() ?? [];
    const cookieMap: Record<string, string> = {};
    for (const raw of setCookies) {
      const pair = raw.split(";")[0] ?? "";
      const eq = pair.indexOf("=");
      if (eq > 0) {
        cookieMap[pair.slice(0, eq).trim()] = decodeURIComponent(
          pair.slice(eq + 1).trim()
        );
      }
    }
    const loginBody = (await loginRes.json()) as {
      user?: { email: string; role: string };
    };
    console.log("5. POST /auth/login:", loginRes.status, loginBody.user);

    // 6. Live GET /auth/me (JWT + active Neon session + 24 permission modules)
    const cookieHeader = `songa_access_token=${cookieMap.songa_access_token}; songa_csrf_token=${cookieMap.songa_csrf_token}`;
    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: cookieHeader },
    });
    const meBody = (await meRes.json()) as {
      user?: { role: string; password_hash?: string };
      permissions?: Record<string, unknown>;
    };
    console.log("6. GET /auth/me:", {
      status: meRes.status,
      role: meBody.user?.role,
      passwordHashExposed: Boolean(meBody.user?.password_hash),
      permissionModules: Object.keys(meBody.permissions ?? {}).length,
    });

    // 7. Live POST /auth/logout (CSRF-checked) + confirm session revoked in Neon
    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        Cookie: cookieHeader,
        Origin: "http://localhost:3000",
        "x-songa-csrf": cookieMap.songa_csrf_token ?? "",
      },
    });
    const meAfter = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: cookieHeader },
    });
    console.log("7. POST /auth/logout:", {
      logoutStatus: logoutRes.status,
      meAfterLogoutStatus: meAfter.status,
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error("Live smoke test failed:", err);
  process.exit(1);
});
