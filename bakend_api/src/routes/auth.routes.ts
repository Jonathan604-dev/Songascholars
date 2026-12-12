// Phase 3: Authentication routes (register, login, refresh, logout, verify-email, forgot/reset password, me).
import { Router } from "express";
import {
  changePasswordController,
  forgotPasswordController,
  getMeController,
  loginController,
  logoutAllController,
  logoutController,
  refreshController,
  registerController,
  resetPasswordController,
  verifyEmailController,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  changePasswordBodySchema,
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
  verifyEmailBodySchema,
} from "../validators/auth.validator.js";

export const authRoutes = Router();

// Public auth endpoints (strictly validated; rate-limited in app.ts)
authRoutes.post(
  "/register",
  validateRequest({ body: registerBodySchema }),
  registerController
);
authRoutes.post(
  "/verify-email",
  validateRequest({ body: verifyEmailBodySchema }),
  verifyEmailController
);
authRoutes.post(
  "/login",
  validateRequest({ body: loginBodySchema }),
  loginController
);
authRoutes.post("/refresh", refreshController);
authRoutes.post(
  "/forgot-password",
  validateRequest({ body: forgotPasswordBodySchema }),
  forgotPasswordController
);
authRoutes.post(
  "/reset-password",
  validateRequest({ body: resetPasswordBodySchema }),
  resetPasswordController
);

// Authenticated auth endpoints
authRoutes.post("/logout", authenticate, logoutController);
authRoutes.post("/logout-all", authenticate, logoutAllController);
authRoutes.get("/me", authenticate, getMeController);
authRoutes.patch(
  "/me/password",
  authenticate,
  validateRequest({ body: changePasswordBodySchema }),
  changePasswordController
);
