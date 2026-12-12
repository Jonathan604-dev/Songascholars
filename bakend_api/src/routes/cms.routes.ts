// Phase 8: Authenticated CMS routes (public content, articles, events, testimonials safeguarding, newsletter, contact inbox).
import { Router } from "express";
import {
  createArticleController,
  createEventController,
  createTestimonialController,
  deleteArticleController,
  deleteEventController,
  deleteTestimonialController,
  getPublicContentController,
  listArticlesController,
  listContactMessagesController,
  listEventRegistrationsController,
  listEventsController,
  listNewsletterController,
  listTestimonialsController,
  sendNewsletterCampaignController,
  unsubscribeNewsletterController,
  updateArticleController,
  updateContactMessageController,
  updateEventController,
  updatePublicContentController,
  updateTestimonialController,
} from "../controllers/cms.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  createArticleBodySchema,
  createEventBodySchema,
  createTestimonialBodySchema,
  sendNewsletterCampaignBodySchema,
  updateArticleBodySchema,
  updateContactMessageBodySchema,
  updateEventBodySchema,
  updatePublicContentBodySchema,
  updateTestimonialBodySchema,
} from "../validators/operations.validator.js";

export const cmsRoutes = Router();
cmsRoutes.use(authenticate);

cmsRoutes.get("/public-content", authorize("content", "view"), getPublicContentController);
cmsRoutes.patch(
  "/public-content",
  authorize("content", "edit"),
  validateRequest({ body: updatePublicContentBodySchema }),
  updatePublicContentController
);

cmsRoutes.get("/articles", authorize("content", "view"), listArticlesController);
cmsRoutes.post(
  "/articles",
  authorize("content", "create"),
  validateRequest({ body: createArticleBodySchema }),
  createArticleController
);
cmsRoutes.patch(
  "/articles/:id",
  authorize("content", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateArticleBodySchema }),
  updateArticleController
);
cmsRoutes.delete(
  "/articles/:id",
  authorize("content", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteArticleController
);

cmsRoutes.get("/events", authorize("events", "view"), listEventsController);
cmsRoutes.post(
  "/events",
  authorize("events", "create"),
  validateRequest({ body: createEventBodySchema }),
  createEventController
);
cmsRoutes.patch(
  "/events/:id",
  authorize("events", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateEventBodySchema }),
  updateEventController
);
cmsRoutes.delete(
  "/events/:id",
  authorize("events", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteEventController
);
cmsRoutes.get(
  "/events/:id/registrations",
  authorize("events", "view"),
  validateRequest({ params: uuidParamSchema }),
  listEventRegistrationsController
);

cmsRoutes.get("/testimonials", authorize("content", "view"), listTestimonialsController);
cmsRoutes.post(
  "/testimonials",
  authorize("content", "create"),
  validateRequest({ body: createTestimonialBodySchema }),
  createTestimonialController
);
cmsRoutes.patch(
  "/testimonials/:id",
  authorize("content", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateTestimonialBodySchema }),
  updateTestimonialController
);
cmsRoutes.delete(
  "/testimonials/:id",
  authorize("content", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteTestimonialController
);

cmsRoutes.get("/newsletter/subscribers", authorize("newsletter", "view"), listNewsletterController);
cmsRoutes.patch(
  "/newsletter/subscribers/:id/unsubscribe",
  authorize("newsletter", "edit"),
  validateRequest({ params: uuidParamSchema }),
  unsubscribeNewsletterController
);
cmsRoutes.post(
  "/newsletter/campaigns/send",
  authorize("newsletter", "approve"),
  validateRequest({ body: sendNewsletterCampaignBodySchema }),
  sendNewsletterCampaignController
);

cmsRoutes.get("/messages", authorize("messages", "view"), listContactMessagesController);
cmsRoutes.patch(
  "/messages/:id",
  authorize("messages", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateContactMessageBodySchema }),
  updateContactMessageController
);
