// AI practice and lesson helper. The service checks age, program settings and limits.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  askLessonHelper,
  deleteScenario,
  finishPractice,
  getAiSetup,
  getConversation,
  getMyAi,
  markConcernReviewed,
  saveAiSettings,
  saveScenario,
  sendPracticeMessage,
  startPractice,
} from "../services/ai-practice.service.js";
import {
  aiMessageBodySchema,
  aiSettingsBodySchema,
  lessonHelperBodySchema,
  scenarioBodySchema,
  startPracticeBodySchema,
} from "../validators/ai-practice.validator.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import { handle } from "./handle.js";

export const aiPracticeRoutes = Router();
aiPracticeRoutes.use(authenticate);
const id = { params: uuidParamSchema };
const staff = authorize("opportunities", "edit");

// Students
aiPracticeRoutes.get("/mine", handle((user) => getMyAi(user)));
aiPracticeRoutes.post(
  "/practice",
  validateRequest({ body: startPracticeBodySchema }),
  handle((user, req) => startPractice(user, req.body.scenarioId), 201)
);
aiPracticeRoutes.post(
  "/practice/:id/messages",
  validateRequest({ ...id, body: aiMessageBodySchema }),
  handle((user, req) => sendPracticeMessage(user, String(req.params.id), req.body.message), 201)
);
aiPracticeRoutes.post(
  "/practice/:id/finish",
  validateRequest(id),
  handle((user, req) => finishPractice(user, String(req.params.id)))
);
aiPracticeRoutes.post(
  "/helper",
  validateRequest({ body: lessonHelperBodySchema }),
  handle((user, req) => askLessonHelper(user, req.body), 201)
);

// Students read their own; staff read the ones marked as a concern
aiPracticeRoutes.get(
  "/conversations/:id",
  validateRequest(id),
  handle((user, req) => getConversation(user, String(req.params.id)))
);

// Staff
aiPracticeRoutes.get("/setup", staff, handle((user) => getAiSetup(user)));
aiPracticeRoutes.put(
  "/settings/:id",
  staff,
  validateRequest({ ...id, body: aiSettingsBodySchema }),
  handle((user, req) => saveAiSettings(user, String(req.params.id), req.body))
);
aiPracticeRoutes.post(
  "/scenarios",
  staff,
  validateRequest({ body: scenarioBodySchema }),
  handle((user, req) => saveScenario(user, null, req.body), 201)
);
aiPracticeRoutes.put(
  "/scenarios/:id",
  staff,
  validateRequest({ ...id, body: scenarioBodySchema }),
  handle((user, req) => saveScenario(user, String(req.params.id), req.body))
);
aiPracticeRoutes.delete(
  "/scenarios/:id",
  staff,
  validateRequest(id),
  handle((user, req) => deleteScenario(user, String(req.params.id)))
);
aiPracticeRoutes.post(
  "/conversations/:id/reviewed",
  staff,
  validateRequest(id),
  handle((user, req) => markConcernReviewed(user, String(req.params.id)))
);
