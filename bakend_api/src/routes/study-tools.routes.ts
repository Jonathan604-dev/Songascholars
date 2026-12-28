// Saved video positions, streaks and badges.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import * as study from "../services/study-tools.service.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import { videoPositionBodySchema } from "../validators/study-tools.validator.js";
import { handle } from "./handle.js";

export const studyToolsRoutes = Router();
studyToolsRoutes.use(authenticate);
const id = { params: uuidParamSchema };

studyToolsRoutes.get("/mine", handle((user) => study.getMyStudyTools(user)));
studyToolsRoutes.put(
  "/lessons/:id/position",
  validateRequest({ ...id, body: videoPositionBodySchema }),
  handle((user, req) => study.saveVideoPosition(user, String(req.params.id), req.body))
);
