// Phase 2 & Phase 3: Centralized security-first constants (Helmet, CORS, Cookies, Lockout).

export const SECURITY_CONSTANTS = {
  accessCookieName: "songa_access_token",
  refreshCookieName: "songa_refresh_token",
  csrfHeaderName: "x-songa-csrf",
  minPasswordLength: 8,
  minorMinAge: 15,
  minorUpperAge: 17,
  programMaxAge: 35,
} as const;
