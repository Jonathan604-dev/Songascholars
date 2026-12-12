// Phase 5 & Phase 10: Weak ETag generator & conditional HTTP 304 response helper.
import crypto from "node:crypto";
import type { Request, Response } from "express";

export const PUBLIC_CACHE_CONTROL =
  "public, max-age=60, stale-while-revalidate=120";

export function generateWeakEtag(payload: unknown): string {
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("base64url")
    .slice(0, 22);
  return `W/"${hash}"`;
}

export function isEtagMatch(
  ifNoneMatchHeader: string | undefined,
  currentEtag: string
): boolean {
  if (!ifNoneMatchHeader) return false;
  const trimmed = ifNoneMatchHeader.trim();
  if (trimmed === "*") return true;

  const stripWeak = (tag: string) => tag.trim().replace(/^W\//i, "");
  const target = stripWeak(currentEtag);

  return trimmed
    .split(",")
    .some((candidate) => stripWeak(candidate) === target);
}

export function sendCachedJson(
  req: Request,
  res: Response,
  payload: unknown,
  cacheControl: string = PUBLIC_CACHE_CONTROL
): void {
  const etag = generateWeakEtag(payload);
  res.setHeader("ETag", etag);
  res.setHeader("Cache-Control", cacheControl);

  if (isEtagMatch(req.header("if-none-match"), etag)) {
    res.status(304).end();
    return;
  }

  res.json(payload);
}
