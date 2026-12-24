// Learning paths, question bank and starting test. The service limits staff to their own programs.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  addBankQuestions,
  deleteBankQuestion,
  deleteLearningPath,
  getGuidanceSetup,
  getMyGuidance,
  getPlacementQuestions,
  listBankQuestions,
  saveLearningPath,
  savePlacementTest,
  submitPlacement,
  updateBankQuestion,
} from "../services/guidance.service.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  addBankQuestionsBodySchema,
  bankListQuerySchema,
  learningPathBodySchema,
  placementAnswersBodySchema,
  placementTestBodySchema,
  updateBankQuestionBodySchema,
} from "../validators/guidance.validator.js";
import { handle } from "./handle.js";

export const guidanceRoutes = Router();
guidanceRoutes.use(authenticate);
const id = { params: uuidParamSchema };
const staff = authorize("opportunities", "edit");

// Students
guidanceRoutes.get("/mine", handle((user) => getMyGuidance(user)));
guidanceRoutes.get(
  "/starting-tests/:id",
  validateRequest(id),
  handle((user, req) => getPlacementQuestions(user, String(req.params.id)))
);
guidanceRoutes.post(
  "/starting-tests/:id/answers",
  validateRequest({ ...id, body: placementAnswersBodySchema }),
  handle((user, req) => submitPlacement(user, String(req.params.id), req.body.answers), 201)
);

// Staff
guidanceRoutes.get("/setup", staff, handle((user) => getGuidanceSetup(user)));
guidanceRoutes.put(
  "/starting-tests/:id",
  staff,
  validateRequest({ ...id, body: placementTestBodySchema }),
  handle((user, req) => savePlacementTest(user, String(req.params.id), req.body))
);
guidanceRoutes.post(
  "/paths",
  staff,
  validateRequest({ body: learningPathBodySchema }),
  handle((user, req) => saveLearningPath(user, null, req.body), 201)
);
guidanceRoutes.put(
  "/paths/:id",
  staff,
  validateRequest({ ...id, body: learningPathBodySchema }),
  handle((user, req) => saveLearningPath(user, String(req.params.id), req.body))
);
guidanceRoutes.delete(
  "/paths/:id",
  staff,
  validateRequest(id),
  handle((user, req) => deleteLearningPath(user, String(req.params.id)))
);
guidanceRoutes.get(
  "/questions",
  staff,
  validateRequest({ query: bankListQuerySchema }),
  handle((user, req) =>
    listBankQuestions(user, req.query.cohortId ? String(req.query.cohortId) : null)
  )
);
guidanceRoutes.post(
  "/questions",
  staff,
  validateRequest({ body: addBankQuestionsBodySchema }),
  handle((user, req) => addBankQuestions(user, req.body), 201)
);
guidanceRoutes.put(
  "/questions/:id",
  staff,
  validateRequest({ ...id, body: updateBankQuestionBodySchema }),
  handle((user, req) => updateBankQuestion(user, String(req.params.id), req.body))
);
guidanceRoutes.delete(
  "/questions/:id",
  staff,
  validateRequest(id),
  handle((user, req) => deleteBankQuestion(user, String(req.params.id)))
);
