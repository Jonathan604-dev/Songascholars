// Phase 6: Authenticated self-service routes (profile, notifications, support tickets).
import { Router } from "express";
import {
  changeOwnPasswordController,
  createSupportTicketController,
  getOwnProfileController,
  getOwnSettingsController,
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
  requestAccountDeletionController,
  requestDeactivationController,
  updateOwnProfileController,
  updateOwnSettingsController,
} from "../controllers/applications.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import {
  addToMySupportTicket,
  answerSupportTicket,
  closeMySupportTicket,
  getSupportTicketForStaff,
  listMySupportTickets,
} from "../services/support.service.js";
import { handle } from "./handle.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  changeOwnPasswordBodySchema,
  createSupportTicketBodySchema,
  supportMessageBodySchema,
  updateOwnProfileBodySchema,
  updateOwnSettingsBodySchema,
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
usersSelfServiceRoutes.post(
  "/me/password",
  validateRequest({ body: changeOwnPasswordBodySchema }),
  changeOwnPasswordController
);
usersSelfServiceRoutes.post("/me/deletion-request", requestAccountDeletionController);
usersSelfServiceRoutes.post("/me/deactivation-request", requestDeactivationController);
usersSelfServiceRoutes.get("/me/settings", getOwnSettingsController);
usersSelfServiceRoutes.patch(
  "/me/settings",
  validateRequest({ body: updateOwnSettingsBodySchema }),
  updateOwnSettingsController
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
supportRoutes.get(
  "/tickets",
  handle(async (user) => ({ items: await listMySupportTickets(user) }))
);
supportRoutes.post(
  "/tickets/:id/messages",
  validateRequest({ params: uuidParamSchema, body: supportMessageBodySchema }),
  handle((user, req) => addToMySupportTicket(user, String(req.params.id), req.body.message), 201)
);
supportRoutes.post(
  "/tickets/:id/close",
  validateRequest({ params: uuidParamSchema }),
  handle((user, req) => closeMySupportTicket(user, String(req.params.id)))
);
// The Songa team reads and answers a request
supportRoutes.get(
  "/tickets/:id",
  authorize("messages", "edit"),
  validateRequest({ params: uuidParamSchema }),
  handle((_user, req) => getSupportTicketForStaff(String(req.params.id)))
);
supportRoutes.post(
  "/tickets/:id/answer",
  authorize("messages", "edit"),
  validateRequest({ params: uuidParamSchema, body: supportMessageBodySchema }),
  handle((user, req) => answerSupportTicket(user, String(req.params.id), req.body.message), 201)
);
