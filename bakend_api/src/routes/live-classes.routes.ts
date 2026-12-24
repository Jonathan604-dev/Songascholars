// Live class booking and recordings. The service checks access to the classroom.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  bookPlace,
  cancelPlace,
  getLiveClass,
  saveLiveClass,
} from "../services/live-classes.service.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import { liveClassBodySchema } from "../validators/live-class.validator.js";
import { handle } from "./handle.js";

export const liveClassRoutes = Router();
liveClassRoutes.use(authenticate);
const id = { params: uuidParamSchema };
const staff = authorize("training", "edit");

// Students
liveClassRoutes.post(
  "/:id/booking",
  validateRequest(id),
  handle((user, req) => bookPlace(user, String(req.params.id)), 201)
);
liveClassRoutes.delete(
  "/:id/booking",
  validateRequest(id),
  handle((user, req) => cancelPlace(user, String(req.params.id)))
);

// Staff
liveClassRoutes.get(
  "/:id",
  staff,
  validateRequest(id),
  handle((user, req) => getLiveClass(user, String(req.params.id)))
);
liveClassRoutes.put(
  "/:id",
  staff,
  validateRequest({ ...id, body: liveClassBodySchema }),
  handle((user, req) => saveLiveClass(user, String(req.params.id), req.body))
);
