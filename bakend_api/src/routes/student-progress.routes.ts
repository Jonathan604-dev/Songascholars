// Weekly goals (students) and student follow-up (staff). The service limits staff to their own programs or cohorts.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  addFollowUpNote,
  getMyWeeklyGoal,
  getStudentProfile,
  listStudentsFallingBehind,
  sendProgressReminder,
  setMyWeeklyGoal,
} from "../services/student-progress.service.js";
import { getStaffDashboard } from "../services/staff-dashboard.service.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import { followUpNoteBodySchema, weeklyGoalBodySchema } from "../validators/learning.validator.js";
import { handle } from "./handle.js";

export const studentProgressRoutes = Router();
studentProgressRoutes.use(authenticate);

studentProgressRoutes.get("/goal", handle((user) => getMyWeeklyGoal(user)));
studentProgressRoutes.put(
  "/goal",
  validateRequest({ body: weeklyGoalBodySchema }),
  handle((user, req) => setMyWeeklyGoal(user, req.body.lessonsPerWeek))
);

studentProgressRoutes.get(
  "/dashboard",
  authorize("training", "view"),
  handle((user) => getStaffDashboard(user))
);
studentProgressRoutes.get(
  "/falling-behind",
  authorize("training", "view"),
  handle((user) => listStudentsFallingBehind(user))
);
studentProgressRoutes.get(
  "/students/:id",
  authorize("training", "view"),
  validateRequest({ params: uuidParamSchema }),
  handle((user, req) => getStudentProfile(user, String(req.params.id)))
);
studentProgressRoutes.post(
  "/students/:id/notes",
  authorize("training", "view"),
  validateRequest({ params: uuidParamSchema, body: followUpNoteBodySchema }),
  handle((user, req) => addFollowUpNote(user, String(req.params.id), req.body), 201)
);
studentProgressRoutes.post(
  "/students/:id/reminder",
  authorize("training", "view"),
  validateRequest({ params: uuidParamSchema }),
  handle((user, req) => sendProgressReminder(user, String(req.params.id)), 201)
);
