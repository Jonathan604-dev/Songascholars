// Phase 6: Authenticated self-service routes (profile, notifications, support tickets).
import { Router } from "express";
import {
  createSupportTicketController,
  getOwnProfileController,
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
  updateOwnProfileController,
} from "../controllers/applications.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  createSupportTicketBodySchema,
  updateOwnProfileBodySchema,
} from "../validators/applications.validator.js";
import { uuidParamSchema } from "../validators/common.validator.js";

export const usersSelfServiceRoutes = Router();
usersSelfServiceRoutes.use(authenticate);
usersSelfServiceRoutes.get("/me/profile", getOwnProfileController);
usersSelfServiceRoutes.patch(
  "/me/profile",
  validateRequest({ body: updateOwnProfileBodySchema }),
  updateOwnProfileController
);

export const notificationsRoutes = Router();
notificationsRoutes.use(authenticate);
notificationsRoutes.get("/", listNotificationsController);
notificationsRoutes.post("/read-all", markAllNotificationsReadController);
notificationsRoutes.patch(
  "/:id/read",
  validateRequest({ params: uuidParamSchema }),
  markNotificationReadController
);

export const supportRoutes = Router();
supportRoutes.use(authenticate);
supportRoutes.post(
  "/tickets",
  validateRequest({ body: createSupportTicketBodySchema }),
  createSupportTicketController
);
