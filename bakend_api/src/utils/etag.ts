// Phase 5 & Phase 10: Weak ETag generator for HTTP 304 Not Modified conditional caching.
import crypto from "node:crypto";

export function generateWeakEtag(payload: unknown): string {
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("base64url")
    .slice(0, 22);
  return `W/"${hash}"`;
}
