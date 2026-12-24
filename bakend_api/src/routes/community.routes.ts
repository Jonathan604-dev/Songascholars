// Class feedback, lesson questions, course reviews, events for learners and leaving a course.
// The services check who may do what.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import * as community from "../services/community.service.js";
import * as events from "../services/learner-events.service.js";
import { submitSessionFeedback } from "../services/learning.service.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  classFeedbackBodySchema,
  hideReviewBodySchema,
  postBodySchema,
  reviewBodySchema,
} from "../validators/community.validator.js";
import { handle } from "./handle.js";

export const communityRoutes = Router();
communityRoutes.use(authenticate);
const id = { params: uuidParamSchema };

communityRoutes.get("/mine", handle((user) => community.getMyCommunity(user)));

communityRoutes.get("/class-feedback", handle((user) => community.listClassFeedbackTotals(user)));
communityRoutes.get(
  "/classes/:id/feedback",
  validateRequest(id),
  handle((user, req) => community.getClassFeedback(user, String(req.params.id)))
);
communityRoutes.put(
  "/classes/:id/feedback",
  validateRequest({ ...id, body: classFeedbackBodySchema }),
  handle((user, req) =>
    submitSessionFeedback(user, { ...req.body, sessionId: String(req.params.id) })
  )
);

communityRoutes.get("/questions", handle((user) => community.listStaffQuestions(user)));
communityRoutes.get(
  "/lessons/:id/questions",
  validateRequest(id),
  handle((user, req) => community.listLessonQuestions(user, String(req.params.id)))
);
communityRoutes.post(
  "/lessons/:id/questions",
  validateRequest({ ...id, body: postBodySchema }),
  handle((user, req) => community.askQuestion(user, String(req.params.id), req.body.body), 201)
);
communityRoutes.post(
  "/questions/:id/answers",
  validateRequest({ ...id, body: postBodySchema }),
  handle((user, req) => community.answerQuestion(user, String(req.params.id), req.body.body), 201)
);
communityRoutes.delete(
  "/questions/:id",
  validateRequest(id),
  handle((user, req) => community.removePost(user, "question", String(req.params.id)))
);
communityRoutes.delete(
  "/answers/:id",
  validateRequest(id),
  handle((user, req) => community.removePost(user, "answer", String(req.params.id)))
);

communityRoutes.get("/reviews", handle((user) => community.listStaffReviews(user)));
communityRoutes.patch(
  "/reviews",
  validateRequest({ body: hideReviewBodySchema }),
  handle((user, req) => community.hideReview(user, req.body))
);
communityRoutes.get(
  "/courses/:id/reviews",
  validateRequest(id),
  handle((user, req) => community.listCourseReviews(user, String(req.params.id)))
);
communityRoutes.put(
  "/courses/:id/review",
  validateRequest({ ...id, body: reviewBodySchema }),
  handle((user, req) => community.saveCourseReview(user, String(req.params.id), req.body))
);

/** Here :id is the classroom the learner is in. */
communityRoutes.post(
  "/classrooms/:id/leave",
  validateRequest(id),
  handle((user, req) => community.leaveCourse(user, String(req.params.id)))
);

communityRoutes.get("/events", handle((user) => events.listLearnerEvents(user)));
communityRoutes.post(
  "/events/:id/place",
  validateRequest(id),
  handle((user, req) => events.joinEvent(user, String(req.params.id)), 201)
);
communityRoutes.delete(
  "/events/:id/place",
  validateRequest(id),
  handle((user, req) => events.leaveEvent(user, String(req.params.id)))
);
