// Phase 4: Authenticated Neon S3 presigned upload/download & media library routes.
import { Router } from "express";
import {
  confirmUploadController,
  deleteDocumentController,
  deleteMediaLibraryController,
  getDocumentDownloadUrlController,
  listDocumentsController,
  listMediaLibraryController,
  presignUploadController,
} from "../controllers/media.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  confirmUploadBodySchema,
  presignUploadBodySchema,
} from "../validators/media.validator.js";

export const mediaRoutes = Router();

// SECURITY: Every route under /api/v1/media requires authentication
mediaRoutes.use(authenticate);

mediaRoutes.post(
  "/presign-upload",
  validateRequest({ body: presignUploadBodySchema }),
  presignUploadController
);

mediaRoutes.post(
  "/confirm-upload",
  validateRequest({ body: confirmUploadBodySchema }),
  confirmUploadController
);

mediaRoutes.get(
  "/library",
  authorize("media", "view"),
  listMediaLibraryController
);

mediaRoutes.delete(
  "/library/:id",
  authorize("media", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteMediaLibraryController
);

mediaRoutes.get("/documents", listDocumentsController);

mediaRoutes.get(
  "/documents/:id/download-url",
  validateRequest({ params: uuidParamSchema }),
  getDocumentDownloadUrlController
);

mediaRoutes.delete(
  "/documents/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteDocumentController
);
