// Phase 3: Authentication controller (HTTP-only cookie management + JSON responses).
import type { NextFunction, Request, Response } from "express";
import {
  buildAuthCookieOptions,
  SECURITY_CONSTANTS,
} from "../config/security.js";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { getEffectivePermissionsForRole } from "../middlewares/rbac.middleware.js";
import {
  changeOwnPassword,
  getAuthenticatedProfile,
  loginWithPassword,
  logoutAllSessions,
  logoutSession,
  registerApplicant,
  requestPasswordReset,
  resetPasswordWithToken,
  rotateRefreshSession,
  verifyEmailToken,
} from "../services/auth.service.js";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../services/mail.service.js";
import { UnauthorizedError } from "../utils/errors.js";
import { parseDurationToMs } from "../utils/jwt.js";
import { generateOpaqueToken } from "../utils/password.js";

function getCookieSecurityFlags() {
  const isProd = process.env.NODE_ENV === "production";
  const secure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : isProd;
  const sameSite = (process.env.COOKIE_SAME_SITE as "lax" | "strict" | "none" | undefined) ?? "lax";
  return { secure, sameSite };
}

function setSessionCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string; refreshExpiresAt: Date }
): string {
  const { secure, sameSite } = getCookieSecurityFlags();
  const accessMaxAgeMs = parseDurationToMs(
    process.env.JWT_ACCESS_EXPIRES_IN ?? "15m",
    15 * 60 * 1000
  );
  const refreshMaxAgeMs = Math.max(
    60_000,
    tokens.refreshExpiresAt.getTime() - Date.now()
  );
  const csrfToken = generateOpaqueToken(24);

  res.cookie(
    SECURITY_CONSTANTS.accessCookieName,
    tokens.accessToken,
    buildAuthCookieOptions({
      secure,
      sameSite,
      maxAgeMs: accessMaxAgeMs,
      httpOnly: true,
    })
  );

  const apiPrefix = process.env.API_PREFIX || "/api/v1";
  res.cookie(SECURITY_CONSTANTS.refreshCookieName, tokens.refreshToken, {
    ...buildAuthCookieOptions({
      secure,
      sameSite,
      maxAgeMs: refreshMaxAgeMs,
      httpOnly: true,
    }),
    path: `${apiPrefix}/auth/refresh`,
  });

  res.cookie(
    SECURITY_CONSTANTS.csrfCookieName,
    csrfToken,
    buildAuthCookieOptions({
      secure,
      sameSite,
      maxAgeMs: refreshMaxAgeMs,
      httpOnly: false,
    })
  );

  return csrfToken;
}

function clearSessionCookies(res: Response): void {
  const { secure, sameSite } = getCookieSecurityFlags();
  const apiPrefix = process.env.API_PREFIX || "/api/v1";

  res.clearCookie(SECURITY_CONSTANTS.accessCookieName, {
    path: "/",
    httpOnly: true,
    secure,
    sameSite,
  });
  res.clearCookie(SECURITY_CONSTANTS.refreshCookieName, {
    path: `${apiPrefix}/auth/refresh`,
    httpOnly: true,
    secure,
    sameSite,
  });
  res.clearCookie(SECURITY_CONSTANTS.csrfCookieName, {
    path: "/",
    httpOnly: false,
    secure,
    sameSite,
  });
}

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await registerApplicant(req.body);
    void sendVerificationEmail({
      to: result.user.email,
      firstName: result.user.firstName,
      token: result.verificationToken,
    });
    res.status(201).json({
      message: "Account created. Please verify your email address to activate your account.",
      user: result.user,
      ...(process.env.NODE_ENV !== "production"
        ? { verificationToken: result.verificationToken }
        : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyEmailController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await verifyEmailToken(req.body.token);
    res.json({
      verified: true,
      message: "Email verified successfully. You may now sign in.",
    });
  } catch (err) {
    next(err);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { user, tokens } = await loginWithPassword({
      email: req.body.email,
      password: req.body.password,
      rememberMe: req.body.rememberMe,
      ipAddress: req.ip,
      userAgent: req.header("user-agent"),
    });

    const csrfToken = setSessionCookies(res, tokens);
    res.json({
      user,
      csrfToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const rawRefreshToken = cookies[SECURITY_CONSTANTS.refreshCookieName];
    if (!rawRefreshToken) {
      throw new UnauthorizedError("Missing refresh token cookie");
    }

    const { user, tokens } = await rotateRefreshSession({
      rawRefreshToken,
      ipAddress: req.ip,
      userAgent: req.header("user-agent"),
    });

    const csrfToken = setSessionCookies(res, tokens);
    res.json({
      user,
      csrfToken,
    });
  } catch (err) {
    clearSessionCookies(res);
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user) {
      await logoutSession(authReq.user.id, authReq.user.sessionId);
    }
    clearSessionCookies(res);
    res.json({ message: "Signed out successfully" });
  } catch (err) {
    next(err);
  }
}

export async function logoutAllController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user) {
      throw new UnauthorizedError("Authentication required");
    }
    await logoutAllSessions(authReq.user.id);
    clearSessionCookies(res);
    res.json({ message: "Signed out from all devices" });
  } catch (err) {
    next(err);
  }
}

export async function forgotPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await requestPasswordReset(req.body.email);
    if (result.resetToken) {
      void sendPasswordResetEmail({
        to: String(req.body.email).trim().toLowerCase(),
        token: result.resetToken,
      });
    }
    // Always return generic 200 to prevent email enumeration
    res.json({
      message:
        "If an active account exists for that email address, password reset instructions have been sent.",
      ...(process.env.NODE_ENV !== "production" && result.resetToken
        ? { resetToken: result.resetToken }
        : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await resetPasswordWithToken({
      token: req.body.token,
      newPassword: req.body.newPassword,
    });
    clearSessionCookies(res);
    res.json({
      message: "Password reset successful. Please sign in with your new password.",
    });
  } catch (err) {
    next(err);
  }
}

export async function getMeController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const profile = await getAuthenticatedProfile(authReq.user.id);
    const permissions = await getEffectivePermissionsForRole(profile.user.role);

    res.json({
      user: profile.user,
      assignedProgramIds: profile.assignedProgramIds,
      permissions,
      // A website on another domain than the API cannot read this cookie itself
      csrfToken: (req.cookies as Record<string, string | undefined> | undefined)?.[
        SECURITY_CONSTANTS.csrfCookieName
      ],
    });
  } catch (err) {
    next(err);
  }
}

export async function changePasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user) {
      throw new UnauthorizedError("Authentication required");
    }

    await changeOwnPassword({
      userId: authReq.user.id,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
      ipAddress: req.ip,
      userAgent: req.header("user-agent"),
    });

    clearSessionCookies(res);
    res.json({
      message: "Password updated successfully. Please sign in again.",
    });
  } catch (err) {
    next(err);
  }
}
