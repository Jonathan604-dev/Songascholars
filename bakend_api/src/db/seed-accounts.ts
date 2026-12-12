// Creates/updates the 3 canonical Songa accounts in live Neon PostgreSQL:
// 1. Super Admin
// 2. Songa Girls Initiative Coordinator (assigned to girls-initiative)
// 3. Songa Leadership Academy Coordinator (assigned to leadership-academy)
import "dotenv/config";
import { disconnectDatabase, getPool } from "../config/database.js";
import { hashPassword } from "../utils/password.js";

interface AccountSeed {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: "super_admin" | "coordinator";
  programSlug?: "girls-initiative" | "leadership-academy";
}

const ACCOUNTS: AccountSeed[] = [
  {
    firstName: "Songa",
    lastName: "Super Admin",
    email: "superadmin@songascholars.org",
    password: process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD || "Songa!SuperAdmin#2026",
    role: "super_admin",
  },
  {
    firstName: "Girls Initiative",
    lastName: "Coordinator",
    email: "girls.initiative@songascholars.org",
    password: process.env.GIRLS_INITIATIVE_PASSWORD || "Songa!GirlsInit#2026",
    role: "coordinator",
    programSlug: "girls-initiative",
  },
  {
    firstName: "Leadership Academy",
    lastName: "Coordinator",
    email: "leadership.academy@songascholars.org",
    password: process.env.LEADERSHIP_ACADEMY_PASSWORD || "Songa!Leadership#2026",
    role: "coordinator",
    programSlug: "leadership-academy",
  },
];

async function main(): Promise<void> {
  const pool = getPool();

  try {
    const programsRes = await pool.query<{ id: string; slug: string; name: string }>(
      "SELECT id, slug, name FROM programs WHERE slug IN ('girls-initiative', 'leadership-academy')"
    );
    const programBySlug = new Map(programsRes.rows.map((p) => [p.slug, p]));

    const results: Array<{
      email: string;
      role: string;
      status: string;
      assignedProgram: string | null;
    }> = [];

    for (const acc of ACCOUNTS) {
      const passwordHash = await hashPassword(acc.password);
      const userRes = await pool.query<{ id: string; email: string; role: string; status: string }>(
        `
          INSERT INTO users (
            first_name, last_name, email, country, role, status, password_hash
          )
          VALUES ($1, $2, $3, 'Rwanda', $4, 'active', $5)
          ON CONFLICT (email) DO UPDATE
          SET first_name = EXCLUDED.first_name,
              last_name = EXCLUDED.last_name,
              role = EXCLUDED.role,
              status = 'active',
              password_hash = EXCLUDED.password_hash,
              failed_login_attempts = 0,
              locked_until = NULL,
              updated_at = NOW()
          RETURNING id, email, role, status
        `,
        [acc.firstName, acc.lastName, acc.email, acc.role, passwordHash]
      );

      const user = userRes.rows[0];
      if (!user) throw new Error(`Failed to upsert ${acc.email}`);

      let assignedProgram: string | null = null;
      if (acc.programSlug) {
        const prog = programBySlug.get(acc.programSlug);
        if (!prog) {
          throw new Error(`Program not found in DB: ${acc.programSlug}`);
        }
        await pool.query(
          `
            INSERT INTO program_staff_assignments (user_id, program_id, assignment_role)
            VALUES ($1, $2, 'coordinator')
            ON CONFLICT (user_id, program_id, assignment_role) DO NOTHING
          `,
          [user.id, prog.id]
        );
        assignedProgram = `${prog.name} (${prog.slug})`;
      }

      results.push({
        email: user.email,
        role: user.role,
        status: user.status,
        assignedProgram,
      });
    }

    console.log("Accounts ready in Neon PostgreSQL:", JSON.stringify(results, null, 2));
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error("Failed to create accounts:", err);
  process.exit(1);
});
