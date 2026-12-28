// Phase 5: Safeguarded public website routes (programs, open opportunities, events, published news, shop, FAQ, contact, newsletter, notify-me).
import { Router } from "express";
import {
  getArticleBySlugController,
  getBootstrapController,
  getEventBySlugController,
  getEventIcsController,
  getEventsController,
  getFaqController,
  getNewsController,
  getOpportunitiesController,
  getOpportunityBySlugController,
  getProgramBySlugController,
  getProgramsController,
  getPublicMediaImageController,
  getShopProductsController,
  notifyMeController,
  registerEventController,
  submitContactController,
  subscribeNewsletterController,
  unsubscribeNewsletterController,
  verifyCertificateController,
} from "../controllers/public.controller.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { slugParamSchema, uuidParamSchema } from "../validators/common.validator.js";
import {
  contactSubmitBodySchema,
  eventRsvpBodySchema,
  newsletterSubscribeBodySchema,
  newsletterUnsubscribeBodySchema,
  notifyMeBodySchema,
  publicEventsQuerySchema,
  publicNewsQuerySchema,
  publicOpportunitiesQuerySchema,
} from "../validators/public.validator.js";

export const publicRoutes = Router();

// Public READ endpoints (strictly sanitized + weak ETag / 304 + Cache-Control)
publicRoutes.get("/bootstrap", getBootstrapController);
publicRoutes.get("/programs", getProgramsController);
publicRoutes.get(
  "/programs/:slug",
  validateRequest({ params: slugParamSchema }),
  getProgramBySlugController
);
publicRoutes.get(
  "/opportunities",
  validateRequest({ query: publicOpportunitiesQuerySchema }),
  getOpportunitiesController
);
publicRoutes.get(
  "/opportunities/:slug",
  validateRequest({ params: slugParamSchema }),
  getOpportunityBySlugController
);
publicRoutes.get(
  "/events",
  validateRequest({ query: publicEventsQuerySchema }),
  getEventsController
);
publicRoutes.get(
  "/events/:slug",
  validateRequest({ params: slugParamSchema }),
  getEventBySlugController
);
publicRoutes.get(
  "/events/:slug/ics",
  validateRequest({ params: slugParamSchema }),
  getEventIcsController
);
publicRoutes.get(
  "/news",
  validateRequest({ query: publicNewsQuerySchema }),
  getNewsController
);
publicRoutes.get(
  "/news/:slug",
  validateRequest({ params: slugParamSchema }),
  getArticleBySlugController
);
publicRoutes.get("/shop/products", getShopProductsController);
publicRoutes.get("/faq", getFaqController);
publicRoutes.get(
  "/media/:id/image",
  validateRequest({ params: uuidParamSchema }),
  getPublicMediaImageController
);
// Any public media file (videos, documents, images); redirects to a signed link
publicRoutes.get(
  "/media/:id/file",
  validateRequest({ params: uuidParamSchema }),
  getPublicMediaImageController
);
publicRoutes.get("/certificates/verify/:code", verifyCertificateController);

// Public WRITE endpoints (rate-limited in app.ts + Zod .strict() + Socket.IO invalidation)
publicRoutes.post(
  "/newsletter/subscribe",
  validateRequest({ body: newsletterSubscribeBodySchema }),
  subscribeNewsletterController
);
publicRoutes.post(
  "/newsletter/unsubscribe",
  validateRequest({ body: newsletterUnsubscribeBodySchema }),
  unsubscribeNewsletterController
);
publicRoutes.post(
  "/contact",
  validateRequest({ body: contactSubmitBodySchema }),
  submitContactController
);
publicRoutes.post(
  "/events/:slug/register",
  validateRequest({ params: slugParamSchema, body: eventRsvpBodySchema }),
  registerEventController
);
publicRoutes.post(
  "/opportunities/:slug/notify-me",
  validateRequest({ params: slugParamSchema, body: notifyMeBodySchema }),
  notifyMeController
);
