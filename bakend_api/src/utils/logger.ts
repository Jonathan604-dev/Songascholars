// Phase 2: Structured JSON logger with automatic redaction of passwords, tokens, and cookies.
export const REDACTED_LOG_FIELDS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.body.password",
  "req.body.newPassword",
  "req.body.refreshToken",
] as const;
