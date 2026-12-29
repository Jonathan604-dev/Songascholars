// Phase 3: Authentication service (Argon2id, refresh token rotation, reuse detection, lockout, minor safeguarding).
import crypto from "node:crypto";
import {
  getPool,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import { SECURITY_CONSTANTS } from "../config/security.js";
import type { RoleKey } from "../types/index.js";
import { forgetSignIns } from "./cache.service.js";
import { sendVerificationEmail } from "./mail.service.js";
import {
  ConflictError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import { signAccessToken } from "../utils/jwt.js";
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from "../utils/password.js";
import { calculateAgeYears } from "../validators/auth.validator.js";
import { invalidateUserSessionCache } from "./cache.service.js";

export interface SafeUserProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string;
  dateOfBirth: string | null;
  role: RoleKey;
  status: "active" | "pending_verification" | "deactivated";
  educationLevel: string | null;
  schoolOrInstitution: string | null;
  bio: string | null;
  avatarUrl: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

interface DbUserRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  country: string;
  date_of_birth: string | Date | null;
  role: RoleKey;
  status: "active" | "pending_verification" | "deactivated";
  password_hash: string;
  education_level: string | null;
  school_or_institution: string | null;
  bio: string | null;
  avatar_url?: string | null;
  failed_login_attempts: number;
  locked_until: string | Date | null;
  last_login_at: string | Date | null;
  created_at: string | Date;
}

interface DbSessionRow {
  id: string;
  user_id: string;
  family_id: string;
  remember_me: boolean;
  expires_at: string | Date;
  revoked_at: string | Date | null;
}

export interface AuthServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

function defaultDeps(): AuthServiceDeps {
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(client)),
  };
}

let activeDeps: AuthServiceDeps | null = null;

export function setAuthServiceDeps(deps: AuthServiceDeps | null): void {
  activeDeps = deps;
}

function getDeps(): AuthServiceDeps {
  return activeDeps ?? defaultDeps();
}

function toSafeUser(row: DbUserRow): SafeUserProfile {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    country: row.country,
    dateOfBirth: row.date_of_birth
      ? new Date(row.date_of_birth).toISOString().slice(0, 10)
      : null,
    role: row.role,
    status: row.status,
    educationLevel: row.education_level,
    schoolOrInstitution: row.school_or_institution,
    bio: row.bio,
    avatarUrl: row.avatar_url ?? null,
    lastLoginAt: row.last_login_at
      ? new Date(row.last_login_at).toISOString()
      : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone?: string;
  country?: string;
  dateOfBirth: string;
  guardian?: {
    guardianName: string;
    relationship: string;
    guardianPhone: string;
    guardianEmail?: string;
    consentGiven: boolean;
  };
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  refreshExpiresAt: Date;
}

export async function registerApplicant(input: RegisterInput): Promise<{
  user: SafeUserProfile;
  verificationToken: string;
}> {
  const age = calculateAgeYears(input.dateOfBirth);
  if (
    Number.isNaN(age) ||
    age < SECURITY_CONSTANTS.minorMinAge ||
    age > SECURITY_CONSTANTS.programMaxAge
  ) {
    throw new ValidationError(
      `Applicant age must be between ${SECURITY_CONSTANTS.minorMinAge} and ${SECURITY_CONSTANTS.programMaxAge} years.`
    );
  }

  const isMinor = age <= SECURITY_CONSTANTS.minorUpperAge;
  if (isMinor) {
    if (!input.guardian || input.guardian.consentGiven !== true) {
      throw new ValidationError(
        "Parent or guardian consent is required for applicants aged 15–17."
      );
    }
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const rawVerifyToken = generateOpaqueToken(32);
  const verifyTokenHash = hashOpaqueToken(rawVerifyToken);
  const verifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const deps = getDeps();

  const existing = await deps.query<{ id: string }>(
    "SELECT id FROM users WHERE email = $1",
    [normalizedEmail]
  );
  if (existing.rows.length > 0) {
    throw new ConflictError("An account with this email address already exists");
  }

  const createdUser = await deps.transaction(async (tx) => {
    // SECURITY: Always hardcode role = 'applicant' on public registration
    const userRes = await tx.query<DbUserRow>(
      `
        INSERT INTO users (
          first_name, last_name, email, phone, country, date_of_birth,
          role, status, password_hash
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'applicant', 'pending_verification', $7)
        RETURNING *
      `,
      [
        input.firstName.trim(),
        input.lastName.trim(),
        normalizedEmail,
        input.phone?.trim() ?? null,
        input.country?.trim() || "Rwanda",
        input.dateOfBirth,
        passwordHash,
      ]
    );

    const userRow = userRes.rows[0];
    if (!userRow) {
      throw new Error("Failed to create applicant record");
    }

    if (isMinor && input.guardian) {
      await tx.query(
        `
          INSERT INTO guardian_consents (
            user_id, guardian_name, relationship, guardian_phone,
            guardian_email, consent_given, consent_date
          )
          VALUES ($1, $2, $3, $4, $5, TRUE, NOW())
        `,
        [
          userRow.id,
          input.guardian.guardianName.trim(),
          input.guardian.relationship.trim(),
          input.guardian.guardianPhone.trim(),
          input.guardian.guardianEmail?.trim() || null,
        ]
      );
    }

    await tx.query(
      `
        INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
        VALUES ($1, $2, $3)
      `,
      [userRow.id, verifyTokenHash, verifyExpiresAt.toISOString()]
    );

    return userRow;
  });

  return {
    user: toSafeUser(createdUser),
    verificationToken: rawVerifyToken,
  };
}

export async function verifyEmailToken(rawToken: string): Promise<{ verified: true }> {
  const tokenHash = hashOpaqueToken(rawToken.trim());
  const deps = getDeps();

  await deps.transaction(async (tx) => {
    const tokenRes = await tx.query<{
      id: string;
      user_id: string;
      expires_at: string | Date;
      used_at: string | Date | null;
    }>(
      `
        SELECT id, user_id, expires_at, used_at
        FROM email_verification_tokens
        WHERE token_hash = $1
      `,
      [tokenHash]
    );

    const tokenRow = tokenRes.rows[0];
    if (
      !tokenRow ||
      tokenRow.used_at !== null ||
      new Date(tokenRow.expires_at).getTime() <= Date.now()
    ) {
      throw new UnauthorizedError(
        "This link was already used or is too old. Sign in with your email and password. If your email is not confirmed yet, we will send you a new link."
      );
    }

    await tx.query(
      "UPDATE email_verification_tokens SET used_at = NOW() WHERE id = $1",
      [tokenRow.id]
    );

    await tx.query(
      `
        UPDATE users
        SET status = 'active', updated_at = NOW()
        WHERE id = $1 AND status = 'pending_verification'
      `,
      [tokenRow.user_id]
    );
  });

  return { verified: true };
}

/** Sends a new confirmation link, but not more than one every two minutes. */
async function sendNewVerificationLink(user: DbUserRow): Promise<void> {
  const token = generateOpaqueToken(32);
  const saved = await getDeps().query(
    `
      INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
      SELECT $1::uuid, $2, NOW() + INTERVAL '24 hours'
      WHERE NOT EXISTS (
        SELECT 1 FROM email_verification_tokens
        WHERE user_id = $1::uuid AND created_at > NOW() - INTERVAL '2 minutes'
      )
      RETURNING id
    `,
    [user.id, hashOpaqueToken(token)]
  );
  if (saved.rows.length > 0) {
    void sendVerificationEmail({ to: user.email, firstName: user.first_name, token });
  }
}

/** Sign-in rules the super admin chose on the Settings page. */
async function signInRules(): Promise<{ maxAttempts: number; sessionDays: number }> {
  const res = await getDeps().query<{ lockout_attempts?: number; session_length_days?: number }>(
    "SELECT lockout_attempts, session_length_days FROM platform_settings WHERE id = 'default'"
  );
  const row = res.rows[0];
  return {
    maxAttempts: Number(row?.lockout_attempts) || Number(process.env.LOGIN_MAX_ATTEMPTS || 5),
    sessionDays:
      Number(row?.session_length_days) || Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 30),
  };
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
  rememberMe?: boolean;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ user: SafeUserProfile; tokens: SessionTokens }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const lockoutMinutes = Number(process.env.LOGIN_LOCKOUT_MINUTES || 15);
  const genericError = new UnauthorizedError("Email or password is incorrect");

  const deps = getDeps();
  const userRes = await deps.query<DbUserRow>(
    "SELECT * FROM users WHERE email = $1",
    [normalizedEmail]
  );

  const user = userRes.rows[0];
  if (!user) {
    throw genericError;
  }

  // Check active lockout
  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    throw genericError;
  }

  // Deactivated users cannot sign in, and are not told why.
  if (user.status !== "active" && user.status !== "pending_verification") {
    throw genericError;
  }

  const validPassword = await verifyPassword(user.password_hash, input.password);
  if (!validPassword) {
    // Reaching here with locked_until set means the lockout expired: start a fresh count.
    const previousAttempts = user.locked_until ? 0 : user.failed_login_attempts;
    const nextAttempts = previousAttempts + 1;
    const { maxAttempts } = await signInRules();
    const shouldLock = nextAttempts >= maxAttempts;
    const lockedUntil = shouldLock
      ? new Date(Date.now() + lockoutMinutes * 60 * 1000).toISOString()
      : null;

    await deps.query(
      `
        UPDATE users
        SET failed_login_attempts = $1,
            locked_until = $2,
            updated_at = NOW()
        WHERE id = $3
      `,
      [nextAttempts, lockedUntil, user.id]
    );

    if (shouldLock) {
      await deps.query(
        `
          INSERT INTO audit_logs (user_id, action, module, ip_address, user_agent, description, status)
          VALUES ($1, 'account_locked', 'auth', $2, $3, $4, 'failed')
        `,
        [
          user.id,
          input.ipAddress ?? null,
          input.userAgent ?? null,
          `Account locked for ${lockoutMinutes} minutes after ${nextAttempts} failed login attempts`,
        ]
      );
    }

    throw genericError;
  }

  // The password is right, so it is safe to say what is missing.
  if (user.status === "pending_verification") {
    await sendNewVerificationLink(user);
    throw new UnauthorizedError(
      "Please confirm your email first. We sent a link to your email. Open it, then sign in here."
    );
  }

  const familyId = crypto.randomUUID();
  const rawRefreshToken = generateOpaqueToken(64);
  const refreshTokenHash = hashOpaqueToken(rawRefreshToken);
  const refreshDays = (await signInRules()).sessionDays;
  const ttlDays = input.rememberMe ? refreshDays : Math.min(refreshDays, 7);
  const refreshExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  const sessionId = await deps.transaction(async (tx) => {
    await tx.query(
      `
        UPDATE users
        SET failed_login_attempts = 0,
            locked_until = NULL,
            last_login_at = NOW(),
            updated_at = NOW()
        WHERE id = $1
      `,
      [user.id]
    );

    const sessionRes = await tx.query<{ id: string }>(
      `
        INSERT INTO user_sessions (
          user_id, token_hash, family_id, ip_address, user_agent, remember_me, expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
      `,
      [
        user.id,
        refreshTokenHash,
        familyId,
        input.ipAddress ?? null,
        input.userAgent ?? null,
        Boolean(input.rememberMe),
        refreshExpiresAt.toISOString(),
      ]
    );

    const createdSession = sessionRes.rows[0];
    if (!createdSession) {
      throw new Error("Failed to create user session");
    }
    return createdSession.id;
  });

  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    sid: sessionId,
  });

  return {
    user: toSafeUser(user),
    tokens: {
      accessToken,
      refreshToken: rawRefreshToken,
      sessionId,
      refreshExpiresAt,
    },
  };
}

export async function rotateRefreshSession(input: {
  rawRefreshToken: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ user: SafeUserProfile; tokens: SessionTokens }> {
  const tokenHash = hashOpaqueToken(input.rawRefreshToken.trim());
  const deps = getDeps();

  const sessionRes = await deps.query<DbSessionRow>(
    `
      SELECT id, user_id, family_id, remember_me, expires_at, revoked_at
      FROM user_sessions
      WHERE token_hash = $1
    `,
    [tokenHash]
  );

  const session = sessionRes.rows[0];
  if (!session) {
    throw new UnauthorizedError("Invalid refresh session");
  }

  // CRITICAL SECURITY: Reuse detection on an already-revoked refresh token!
  if (session.revoked_at !== null) {
    await deps.transaction(async (tx) => {
      await tx.query(
        `
          UPDATE user_sessions
          SET revoked_at = NOW()
          WHERE family_id = $1 AND revoked_at IS NULL
        `,
        [session.family_id]
      );

      await tx.query(
        `
          INSERT INTO audit_logs (user_id, action, module, target_id, ip_address, user_agent, description, status)
          VALUES ($1, 'refresh_token_reuse_detected', 'auth', $2, $3, $4, $5, 'failed')
        `,
        [
          session.user_id,
          session.family_id,
          input.ipAddress ?? null,
          input.userAgent ?? null,
          "Revoked refresh token reuse detected; entire session family revoked",
        ]
      );
    });
    forgetSignIns();

    invalidateUserSessionCache(session.user_id);
    throw new UnauthorizedError("Session invalidated due to token reuse detection");
  }

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    throw new UnauthorizedError("Refresh session has expired");
  }

  const userRes = await deps.query<DbUserRow>(
    "SELECT * FROM users WHERE id = $1",
    [session.user_id]
  );
  const user = userRes.rows[0];
  if (!user || user.status !== "active") {
    throw new UnauthorizedError("Account is not active");
  }

  const nextRawRefreshToken = generateOpaqueToken(64);
  const nextRefreshHash = hashOpaqueToken(nextRawRefreshToken);
  const refreshDays = (await signInRules()).sessionDays;
  const ttlDays = session.remember_me ? refreshDays : Math.min(refreshDays, 7);
  const nextExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  const nextSessionId = await deps.transaction(async (tx) => {
    await tx.query(
      "UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1",
      [session.id]
    );

    const inserted = await tx.query<{ id: string }>(
      `
        INSERT INTO user_sessions (
          user_id, token_hash, family_id, ip_address, user_agent, remember_me, expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
      `,
      [
        user.id,
        nextRefreshHash,
        session.family_id,
        input.ipAddress ?? null,
        input.userAgent ?? null,
        session.remember_me,
        nextExpiresAt.toISOString(),
      ]
    );

    const row = inserted.rows[0];
    if (!row) {
      throw new Error("Failed to rotate refresh session");
    }
    return row.id;
  });
  forgetSignIns();

  invalidateUserSessionCache(user.id);

  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    sid: nextSessionId,
  });

  return {
    user: toSafeUser(user),
    tokens: {
      accessToken,
      refreshToken: nextRawRefreshToken,
      sessionId: nextSessionId,
      refreshExpiresAt: nextExpiresAt,
    },
  };
}

export async function logoutSession(
  userId: string,
  sessionId: string
): Promise<void> {
  const deps = getDeps();
  await deps.query(
    "UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL",
    [sessionId]
  );
  invalidateUserSessionCache(userId);
}

export async function logoutAllSessions(userId: string): Promise<void> {
  const deps = getDeps();
  await deps.query(
    "UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL",
    [userId]
  );
  invalidateUserSessionCache(userId);
}

export async function requestPasswordReset(email: string): Promise<{
  resetToken?: string;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const deps = getDeps();

  const userRes = await deps.query<{ id: string; status: string }>(
    "SELECT id, status FROM users WHERE email = $1",
    [normalizedEmail]
  );
  const user = userRes.rows[0];
  if (!user || user.status !== "active") {
    return {};
  }

  const rawResetToken = generateOpaqueToken(32);
  const tokenHash = hashOpaqueToken(rawResetToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await deps.query(
    `
      INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
      VALUES ($1, $2, $3)
    `,
    [user.id, tokenHash, expiresAt.toISOString()]
  );

  return { resetToken: rawResetToken };
}

export async function resetPasswordWithToken(input: {
  token: string;
  newPassword: string;
}): Promise<void> {
  const tokenHash = hashOpaqueToken(input.token.trim());
  const nextPasswordHash = await hashPassword(input.newPassword);
  const deps = getDeps();

  const userId = await deps.transaction(async (tx) => {
    const tokenRes = await tx.query<{
      id: string;
      user_id: string;
      expires_at: string | Date;
      used_at: string | Date | null;
    }>(
      `
        SELECT id, user_id, expires_at, used_at
        FROM password_reset_tokens
        WHERE token_hash = $1
      `,
      [tokenHash]
    );

    const tokenRow = tokenRes.rows[0];
    if (
      !tokenRow ||
      tokenRow.used_at !== null ||
      new Date(tokenRow.expires_at).getTime() <= Date.now()
    ) {
      throw new UnauthorizedError("This link was already used or is too old. Go to \"Forgot password?\" and ask for a new one.");
    }

    await tx.query(
      "UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1",
      [tokenRow.id]
    );

    await tx.query(
      `
        UPDATE users
        SET password_hash = $1,
            failed_login_attempts = 0,
            locked_until = NULL,
            updated_at = NOW()
        WHERE id = $2
      `,
      [nextPasswordHash, tokenRow.user_id]
    );

    // Revoke ALL existing sessions on password reset
    await tx.query(
      `
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE user_id = $1 AND revoked_at IS NULL
      `,
      [tokenRow.user_id]
    );
    return tokenRow.user_id;
  });
  invalidateUserSessionCache(userId);
}

export async function changeOwnPassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<void> {
  const deps = getDeps();
  const userRes = await deps.query<DbUserRow>(
    "SELECT * FROM users WHERE id = $1",
    [input.userId]
  );
  const user = userRes.rows[0];
  if (!user || user.status !== "active") {
    throw new UnauthorizedError("Account is not active");
  }

  const matches = await verifyPassword(user.password_hash, input.currentPassword);
  if (!matches) {
    throw new UnauthorizedError("Current password is incorrect");
  }

  const nextHash = await hashPassword(input.newPassword);
  await deps.transaction(async (tx) => {
    await tx.query(
      `
        UPDATE users
        SET password_hash = $1, updated_at = NOW()
        WHERE id = $2
      `,
      [nextHash, user.id]
    );

    await tx.query(
      `
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE user_id = $1 AND revoked_at IS NULL
      `,
      [user.id]
    );

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, ip_address, user_agent, description, status)
        VALUES ($1, 'password_changed', 'auth', $2, $3, 'User changed account password; all sessions revoked', 'success')
      `,
      [user.id, input.ipAddress ?? null, input.userAgent ?? null]
    );
  });
  invalidateUserSessionCache(user.id);
}

export async function getAuthenticatedProfile(userId: string): Promise<{
  user: SafeUserProfile;
  assignedProgramIds: string[];
}> {
  const deps = getDeps();
  const userRes = await deps.query<DbUserRow>(
    "SELECT * FROM users WHERE id = $1",
    [userId]
  );
  const user = userRes.rows[0];
  if (!user) {
    throw new UnauthorizedError("User not found");
  }

  const assignmentsRes = await deps.query<{ program_id: string }>(
    "SELECT program_id FROM program_staff_assignments WHERE user_id = $1",
    [userId]
  );

  return {
    user: toSafeUser(user),
    assignedProgramIds: assignmentsRes.rows.map((r) => r.program_id),
  };
}
