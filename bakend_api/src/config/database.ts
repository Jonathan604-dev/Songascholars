// Phase 1 & Phase 2: Neon PostgreSQL Prisma Client singleton.
// Uses pooled DATABASE_URL at runtime and DIRECT_URL for Prisma migrations.
// Implement singleton PrismaClient export in Phase 2.

export const DATABASE_CONFIG = {
  provider: "postgresql",
  host: "neon",
  sslRequired: true,
} as const;
