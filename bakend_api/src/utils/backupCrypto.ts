// Phase 9: AES-256-GCM authenticated encryption & decryption for Super Admin database backups.
import crypto from "node:crypto";
import { ValidationError } from "./errors.js";

export interface EncryptedBackupEnvelope {
  schemaVersion: 1;
  algorithm: "aes-256-gcm";
  createdAt: string;
  iv: string;
  authTag: string;
  ciphertext: string;
}

function deriveAes256Key(rawKey?: string): Buffer {
  const key = rawKey ?? process.env.BACKUP_ENCRYPTION_KEY;
  if (!key || key.trim().length < 16) {
    throw new Error(
      "BACKUP_ENCRYPTION_KEY must be configured (minimum 16 characters) for encrypted backups."
    );
  }
  return crypto.createHash("sha256").update(key, "utf8").digest();
}

export function encryptBackupSnapshot(
  snapshot: Record<string, unknown>,
  rawKey?: string
): EncryptedBackupEnvelope {
  const key = deriveAes256Key(rawKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const plaintext = Buffer.from(JSON.stringify(snapshot), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    schemaVersion: 1,
    algorithm: "aes-256-gcm",
    createdAt: new Date().toISOString(),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  };
}

export function decryptBackupSnapshot(
  envelope: EncryptedBackupEnvelope,
  rawKey?: string
): Record<string, unknown> {
  if (
    envelope.schemaVersion !== 1 ||
    envelope.algorithm !== "aes-256-gcm" ||
    !envelope.iv ||
    !envelope.authTag ||
    !envelope.ciphertext
  ) {
    throw new ValidationError("Invalid encrypted backup envelope format or schemaVersion");
  }

  const key = deriveAes256Key(rawKey);
  try {
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(envelope.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(envelope.authTag, "base64"));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, "base64")),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new ValidationError(
      "Failed to decrypt backup envelope: invalid key or tampered ciphertext"
    );
  }
}
