// Phase 3: Argon2id password hashing, verification & cryptographic token hashing helpers.
import argon2 from "argon2";
import crypto from "node:crypto";

const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
};

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  plainPassword: string
): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(byteLength = 64): string {
  return crypto.randomBytes(byteLength).toString("hex");
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export const passwordUtils = {
  hashPassword,
  verifyPassword,
  generateOpaqueToken,
  hashOpaqueToken,
};
