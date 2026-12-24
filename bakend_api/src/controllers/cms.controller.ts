// Phase 8: CMS controller.
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import {
  createCmsArticle,
  createCmsEvent,
  createCmsTestimonial,
  deleteCmsArticle,
  deleteCmsEvent,
  deleteCmsTestimonial,
  getCmsPublicContent,
  listCmsArticles,
  listCmsEvents,
  listCmsTestimonials,
  listContactMessages,
  listEventRegistrations,
  listNewsletterSubscribers,
  sendNewsletterCampaign,
  unsubscribeNewsletterSubscriber,
  updateCmsArticle,
  updateCmsEvent,
  updateCmsPublicContent,
  updateCmsTestimonial,
  updateContactMessage,
} from "../services/cms.service.js";
import { UnauthorizedError } from "../utils/errors.js";

function requireUser(req: Request) {
  const user = (req as AuthenticatedRequest).user;
  if (!user) throw new UnauthorizedError("Authentication required");
  return user;
}

export async function getPublicContentController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await getCmsPublicContent());
  } catch (err) {
    next(err);
  }
}

export async function updatePublicContentController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateCmsPublicContent(requireUser(req), req.body.contentJson));
  } catch (err) {
    next(err);
  }
}

export async function listArticlesController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listCmsArticles() });
  } catch (err) {
    next(err);
  }
}

export async function createArticleController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await createCmsArticle(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function updateArticleController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateCmsArticle(String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export async function deleteArticleController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await deleteCmsArticle(String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function listEventsController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listCmsEvents() });
  } catch (err) {
    next(err);
  }
}

export async function createEventController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await createCmsEvent(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function updateEventController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateCmsEvent(requireUser(req), String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export async function deleteEventController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await deleteCmsEvent(String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function listEventRegistrationsController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listEventRegistrations(requireUser(req), String(req.params.id)) });
  } catch (err) {
    next(err);
  }
}

export async function listTestimonialsController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listCmsTestimonials() });
  } catch (err) {
    next(err);
  }
}

export async function createTestimonialController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await createCmsTestimonial(req.body));
  } catch (err) {
    next(err);
  }
}

export async function updateTestimonialController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateCmsTestimonial(String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export async function deleteTestimonialController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await deleteCmsTestimonial(String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function listNewsletterController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listNewsletterSubscribers() });
  } catch (err) {
    next(err);
  }
}

export async function unsubscribeNewsletterController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await unsubscribeNewsletterSubscriber(String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function sendNewsletterCampaignController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(202).json(await sendNewsletterCampaign(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function listContactMessagesController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listContactMessages() });
  } catch (err) {
    next(err);
  }
}

export async function updateContactMessageController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateContactMessage(String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export const cmsController = {
  getPublicContentController,
  updatePublicContentController,
  listArticlesController,
  createArticleController,
  updateArticleController,
  deleteArticleController,
  listEventsController,
  createEventController,
  updateEventController,
  deleteEventController,
  listEventRegistrationsController,
  listTestimonialsController,
  createTestimonialController,
  updateTestimonialController,
  deleteTestimonialController,
  listNewsletterController,
  unsubscribeNewsletterController,
  sendNewsletterCampaignController,
  listContactMessagesController,
  updateContactMessageController,
};
