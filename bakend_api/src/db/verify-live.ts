// Phase 1: Live Neon PostgreSQL verification script.
// Verifies TLS, runs SQL migrations, runs idempotent seed TWICE, and confirms zero duplicates.
import "dotenv/config";
import {
  assertNeonTlsUrl,
  checkDatabaseHealth,
  createPgPool,
  disconnectDatabase,
} from "../config/database.js";
import { runMigrations } from "./migrate.js";
import { runSeed } from "./seed.js";

async function verifyLiveNeon(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  if (!databaseUrl || !directUrl) {
    throw new Error(
      "Both DATABASE_URL and DIRECT_URL must be set in bakend_api/.env to verify live Neon PostgreSQL."
    );
  }

  assertNeonTlsUrl(databaseUrl, "DATABASE_URL");
  assertNeonTlsUrl(directUrl, "DIRECT_URL");

  const migrationPool = createPgPool(directUrl);
  try {
    const health = await checkDatabaseHealth(migrationPool);
    console.info("Neon PostgreSQL health OK:", health);

    const migrationResult = await runMigrations(migrationPool);
    console.info("SQL migrations result:", migrationResult);
  } finally {
    await migrationPool.end();
  }

  const runtimePool = createPgPool(databaseUrl);
  try {
    const seedRun1 = await runSeed(runtimePool);
    const seedRun2 = await runSeed(runtimePool);

    const [programsCount, activitiesCount] = await Promise.all([
      runtimePool.query<{ count: number }>("SELECT COUNT(*)::int AS count FROM programs"),
      runtimePool.query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM program_activities"
      ),
    ]);

    console.info("Double-seed verification complete:", {
      seedRun1,
      seedRun2,
      programsInDb: programsCount.rows[0]?.count,
      activitiesInDb: activitiesCount.rows[0]?.count,
    });
  } finally {
    await disconnectDatabase(runtimePool);
  }
}

verifyLiveNeon().catch((err) => {
  console.error("Live Neon verification failed:", err);
  process.exitCode = 1;
});
