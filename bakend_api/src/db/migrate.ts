// Phase 1: Idempotent SQL migration runner for Neon PostgreSQL (uses DIRECT_URL).
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import {
  assertNeonTlsUrl,
  createPgPool,
  type QueryExecutor,
} from "../config/database.js";

export interface MigrationSummary {
  applied: string[];
  skipped: string[];
}

export async function runMigrations(
  executor: QueryExecutor,
  sqlDir: string = path.resolve(process.cwd(), "sql")
): Promise<MigrationSummary> {
  await executor.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRes = await executor.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations"
  );
  const alreadyApplied = new Set(appliedRes.rows.map((r) => r.filename));

  const files = fs
    .readdirSync(sqlDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    if (alreadyApplied.has(file)) {
      skipped.push(file);
      continue;
    }

    const sql = fs.readFileSync(path.join(sqlDir, file), "utf8");
    await executor.query("BEGIN");
    try {
      await executor.query(sql);
      await executor.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1)",
        [file]
      );
      await executor.query("COMMIT");
      applied.push(file);
    } catch (err) {
      await executor.query("ROLLBACK");
      throw err;
    }
  }

  return { applied, skipped };
}

const isDirectExecution =
  typeof require !== "undefined" && require.main === module;

if (isDirectExecution) {
  const migrationUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!migrationUrl) {
    console.error("DIRECT_URL (or DATABASE_URL) must be set to run migrations.");
    process.exit(1);
  }
  assertNeonTlsUrl(migrationUrl, "DIRECT_URL");
  const pool = createPgPool(migrationUrl);

  runMigrations(pool)
    .then((summary) => {
      console.info("Songa Scholars SQL migrations completed:", summary);
    })
    .catch((err) => {
      console.error("Songa Scholars SQL migrations failed:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
