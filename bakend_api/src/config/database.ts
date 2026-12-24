// Phase 1 & Phase 2: Neon PostgreSQL `pg` connection pool & parameterized query helpers.
// Uses pooled DATABASE_URL at runtime and DIRECT_URL for SQL migrations.
import { Pool, types, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

// Plain dates (birth dates, class and event days) stay as "YYYY-MM-DD" text.
// The driver would otherwise turn them into local midnight, which becomes the
// day before once written as UTC on a computer in Rwanda.
types.setTypeParser(types.builtins.DATE, (value) => value);

export const DATABASE_CONFIG = {
  provider: "postgresql",
  driver: "pg",
  host: "neon",
  sslRequired: true,
} as const;

export interface QueryExecutor {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[]
  ): Promise<QueryResult<T>>;
}

declare global {
  // eslint-disable-next-line no-var
  var __songaPgPool: Pool | undefined;
}

/**
 * Ensures a Neon PostgreSQL connection string enforces TLS (sslmode=require or verify-full).
 * Allows localhost/127.0.0.1 connections only in local test/development environments.
 */
export function assertNeonTlsUrl(url: string, label: string): void {
  if (!url || !url.trim()) {
    throw new Error(`${label} is required.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${label} is not a valid PostgreSQL connection URL.`);
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`${label} must use postgresql:// or postgres:// protocol.`);
  }

  const isLocalHost =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();

  if (!isLocalHost && sslMode !== "require" && sslMode !== "verify-full") {
    throw new Error(
      `${label} must enforce TLS with sslmode=require (or verify-full) for remote Neon PostgreSQL.`
    );
  }
}

export function createPgPool(connectionString?: string): Pool {
  const url = connectionString ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  assertNeonTlsUrl(url, "DATABASE_URL");

  const parsed = new URL(url);
  const isLocalHost =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

  const pool = new Pool({
    connectionString: url,
    ssl: isLocalHost ? false : { rejectUnauthorized: true },
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 30_000,
  });

  // Prevent unhandled error crashes when Neon serverless closes an idle TCP socket
  pool.on("error", (err) => {
    // eslint-disable-next-line no-console
    console.warn("[pg-pool] Idle client error (handled):", err.message);
  });

  return pool;
}

export function getPool(): Pool {
  if (!globalThis.__songaPgPool) {
    globalThis.__songaPgPool = createPgPool();
  }
  return globalThis.__songaPgPool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: readonly unknown[],
  executor: QueryExecutor = getPool()
): Promise<QueryResult<T>> {
  return executor.query<T>(text, params ? [...params] : undefined);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
  pool: Pool = getPool()
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/** Wraps a client so `query` also works when it is passed on by itself, like `tx.query`. */
export function toExecutor(client: PoolClient): QueryExecutor {
  return {
    query: (text, params) => client.query(text, params ? [...params] : undefined),
  };
}

export async function checkDatabaseHealth(
  executor: QueryExecutor = getPool()
): Promise<{ ok: boolean; latencyMs: number }> {
  const startedAt = Date.now();
  await executor.query("SELECT 1");
  return {
    ok: true,
    latencyMs: Date.now() - startedAt,
  };
}

export async function disconnectDatabase(pool?: Pool): Promise<void> {
  const target = pool ?? globalThis.__songaPgPool;
  if (target) {
    await target.end();
    if (!pool) {
      globalThis.__songaPgPool = undefined;
    }
  }
}
