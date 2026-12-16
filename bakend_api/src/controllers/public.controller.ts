// Phase 5: Public website controller (cached reads with weak ETag/304 + safeguarded visitor writes).
import type { NextFunction, Request, Response } from "express";
import { getPool } from "../config/database.js";
import { cacheService } from "../services/cache.service.js";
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
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(404).end();
      return;
    }
    const cacheKey = `public:media-img:${id}`;
    let cached = cacheService.get<{ mimeType: string; url: string }>(cacheKey);
    if (!cached) {
      const r = await getPool().query<{ mime_type: string | null; url: string | null }>(
        "SELECT mime_type, url FROM media_items WHERE id = $1 LIMIT 1",
        [id]
      );
      const row = r.rows[0];
      if (!row?.url) {
        res.status(404).end();
        return;
      }
      cached = {
        mimeType: row.mime_type || "image/jpeg",
        url: row.url,
      };
      cacheService.set(cacheKey, cached, 3600);
    }

    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");

    if (cached.url.startsWith("data:")) {
      const match = /^data:([^;]+);base64,(.+)$/s.exec(cached.url);
      if (match && match[2]) {
        const buf = Buffer.from(match[2], "base64");
        res.setHeader("Content-Type", match[1] || cached.mimeType);
        res.send(buf);
        return;
      }
    }

    res.redirect(cached.url);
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
