// Phase 5: Public website controller (cached reads with weak ETag/304 + safeguarded visitor writes).
import type { NextFunction, Request, Response } from "express";
import { getPublicMediaFileTarget } from "../services/media.service.js";
import { verifyCertificateByCode } from "../services/learning.service.js";
import type { ValidatedPayload } from "../middlewares/validate.middleware.js";
import {
  buildPublicEventIcs,
  getPublicArticleBySlug,
  getPublicBootstrap,
  getPublicEventBySlug,
  getPublicEvents,
  getPublicFaq,
  getPublicNews,
  getPublicOpportunities,
  getPublicOpportunityBySlug,
  getPublicProgramBySlug,
  getPublicPrograms,
  getPublicShopProducts,
  joinOpportunityWaitlist,
  registerForPublicEvent,
  submitPublicContact,
  subscribeNewsletter,
  unsubscribeNewsletterByToken,
} from "../services/public.service.js";
import { sendCachedJson } from "../utils/etag.js";

function getValidatedQuery<T>(req: Request): T {
  const validated = (req as Request & { validated?: ValidatedPayload }).validated;
  return (validated?.query ?? req.query) as T;
}

export async function getBootstrapController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getPublicBootstrap();
    sendCachedJson(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getProgramsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const programs = await getPublicPrograms();
    sendCachedJson(req, res, { items: programs });
  } catch (err) {
    next(err);
  }
}

export async function getProgramBySlugController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const program = await getPublicProgramBySlug(String(req.params.slug));
    sendCachedJson(req, res, program);
  } catch (err) {
    next(err);
  }
}

export async function getOpportunitiesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<{
      page: number;
      pageSize: number;
      program?: string;
      status?: string;
      category?: string;
      search?: string;
    }>(req);
    const data = await getPublicOpportunities(query);
    sendCachedJson(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getOpportunityBySlugController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getPublicOpportunityBySlug(String(req.params.slug));
    sendCachedJson(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getEventsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<{
      page: number;
      pageSize: number;
      status?: "upcoming" | "past";
      category?: string;
    }>(req);
    const data = await getPublicEvents(query);
    sendCachedJson(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getEventBySlugController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getPublicEventBySlug(String(req.params.slug));
    sendCachedJson(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getEventIcsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { fileName, icsContent } = await buildPublicEventIcs(
      String(req.params.slug)
    );
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(icsContent);
  } catch (err) {
    next(err);
  }
}

export async function getNewsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<{
      page: number;
      pageSize: number;
      category?: string;
    }>(req);
    const data = await getPublicNews(query);
    sendCachedJson(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getArticleBySlugController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getPublicArticleBySlug(String(req.params.slug));
    sendCachedJson(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getShopProductsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const items = await getPublicShopProducts();
    sendCachedJson(req, res, { items });
  } catch (err) {
    next(err);
  }
}

export async function getFaqController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const items = await getPublicFaq();
    sendCachedJson(req, res, { items });
  } catch (err) {
    next(err);
  }
}

export async function verifyCertificateController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await verifyCertificateByCode(String(req.params.code ?? ""));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function subscribeNewsletterController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await subscribeNewsletter(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function unsubscribeNewsletterController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.json(await unsubscribeNewsletterByToken(req.body.token));
  } catch (err) {
    next(err);
  }
}

export async function submitContactController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await submitPublicContact(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function registerEventController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await registerForPublicEvent(
      String(req.params.slug),
      req.body
    );
    res.status(result.alreadyRegistered ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getPublicMediaImageController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const target = await getPublicMediaFileTarget(String(req.params.id ?? "").trim());
    if (!target) {
      res.status(404).end();
      return;
    }
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    if (target.kind === "data") {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Content-Type", target.mimeType);
      res.send(target.body);
      return;
    }
    // Signed links expire: only cache the redirect briefly
    res.setHeader("Cache-Control", `private, max-age=${target.maxAgeSeconds}`);
    res.redirect(302, target.url);
  } catch (err) {
    next(err);
  }
}

export async function notifyMeController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await joinOpportunityWaitlist(
      String(req.params.slug),
      req.body
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export const publicController = {
  getBootstrapController,
  getProgramsController,
  getProgramBySlugController,
  getOpportunitiesController,
  getOpportunityBySlugController,
  getEventsController,
  getEventBySlugController,
  getEventIcsController,
  getNewsController,
  getArticleBySlugController,
  getShopProductsController,
  getFaqController,
  subscribeNewsletterController,
  submitContactController,
  registerEventController,
  notifyMeController,
};
