// Phase 3: JWT signing & verification helpers (access token strictly separated from opaque refresh token).
import jwt, { type SignOptions } from "jsonwebtoken";
import type { RoleKey } from "../types/index.js";
import { UnauthorizedError } from "./errors.js";

export interface AccessTokenPayload {
  sub: string;
  role: RoleKey;
  sid: string;
  type: "access";
  iat?: number;
  exp?: number;
}

function getAccessSecret(overrideSecret?: string): string {
  const secret = overrideSecret ?? process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_ACCESS_SECRET must be configured (minimum 32 characters).");
  }
  return secret;
}

export function signAccessToken(
  payload: Omit<AccessTokenPayload, "type" | "iat" | "exp">,
  options?: { secret?: string; expiresIn?: string }
): string {
  const secret = getAccessSecret(options?.secret);
  const expiresIn = (options?.expiresIn ??
    process.env.JWT_ACCESS_EXPIRES_IN ??
    "15m") as SignOptions["expiresIn"];

  return jwt.sign(
    {
      sub: payload.sub,
      role: payload.role,
      sid: payload.sid,
      type: "access",
    },
    secret,
    {
      algorithm: "HS256",
      expiresIn,
      issuer: "songa-scholars-api",
      audience: "songa-scholars-web",
    }
  );
}

export function verifyAccessToken(
  token: string,
  overrideSecret?: string
): AccessTokenPayload {
  const secret = getAccessSecret(overrideSecret);
  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer: "songa-scholars-api",
      audience: "songa-scholars-web",
    });

    if (typeof decoded !== "object" || decoded === null) {
      throw new UnauthorizedError("Invalid access token payload");
    }

    const parsed = decoded as Partial<AccessTokenPayload>;
    if (
      parsed.type !== "access" ||
      typeof parsed.sub !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.sid !== "string"
    ) {
      throw new UnauthorizedError("Malformed access token claims");
    }

    return parsed as AccessTokenPayload;
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError("Invalid or expired access token");
  }
}

export function parseDurationToMs(duration: string, fallbackMs: number): number {
  const match = duration.trim().match(/^(\d+)\s*([smhd])$/i);
  if (!match) return fallbackMs;
  const value = Number(match[1]);
  const unit = (match[2] ?? "m").toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1_000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return value * (multipliers[unit] ?? 60_000);
}

export const jwtUtils = {
  signAccessToken,
  verifyAccessToken,
  parseDurationToMs,
};
