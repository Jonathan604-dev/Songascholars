// Phase 4: Media library & private documents controller.
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import {
  confirmUpload,
  deletePrivateDocument,
  deletePublicMedia,
  getPrivateDocumentDownloadUrl,
  listDocuments,
  listPublicMedia,
  presignUpload,
} from "../services/media.service.js";
import { UnauthorizedError } from "../utils/errors.js";

function requireUser(req: Request) {
  const user = (req as AuthenticatedRequest).user;
  if (!user) {
    throw new UnauthorizedError("Authentication required");
  }
  return user;
}

export async function presignUploadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = requireUser(req);
    const result = await presignUpload(user, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function confirmUploadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = requireUser(req);
    const result = await confirmUpload(user, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listMediaLibraryController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const items = await listPublicMedia();
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function deleteMediaLibraryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = requireUser(req);
    await deletePublicMedia(user, String(req.params.id));
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function listDocumentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = requireUser(req);
    const documents = await listDocuments(user);
    res.json({ documents });
  } catch (err) {
    next(err);
  }
}

export async function getDocumentDownloadUrlController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = requireUser(req);
    const result = await getPrivateDocumentDownloadUrl(
      user,
      String(req.params.id)
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = requireUser(req);
    await deletePrivateDocument(user, String(req.params.id));
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
