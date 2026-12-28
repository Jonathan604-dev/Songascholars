// Phase 8: Authenticated Finance & Girls' Scrunchies sustainability routes.
import { Router } from "express";
import {
  attachReceiptController,
  createProductController,
  createTransactionController,
  exportFinanceReportController,
  getFinanceOverviewController,
  listBudgetsController,
  listProductsController,
  listSalesController,
  listTransactionsController,
  recordSaleController,
  updateProductController,
  updateTransactionController,
  upsertBudgetController,
} from "../controllers/finance.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  attachReceiptBodySchema,
  createProductBodySchema,
  createSaleBodySchema,
  createTransactionBodySchema,
  updateProductBodySchema,
  updateTransactionBodySchema,
  upsertBudgetBodySchema,
} from "../validators/operations.validator.js";

export const financeRoutes = Router();
financeRoutes.use(authenticate);

financeRoutes.get("/overview", authorize("finance", "view"), getFinanceOverviewController);

financeRoutes.get("/transactions", authorize("finance", "view"), listTransactionsController);
financeRoutes.post(
  "/transactions",
  authorize("finance", "create"),
  validateRequest({ body: createTransactionBodySchema }),
  createTransactionController
);
financeRoutes.patch(
  "/transactions/:id",
  authorize("finance", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateTransactionBodySchema }),
  updateTransactionController
);

financeRoutes.post(
  "/transactions/:id/documents",
  authorize("finance", "create"),
  validateRequest({ params: uuidParamSchema, body: attachReceiptBodySchema }),
  attachReceiptController
);

financeRoutes.get("/budgets", authorize("budgets", "view"), listBudgetsController);
financeRoutes.post(
  "/budgets",
  authorize("budgets", "create"),
  validateRequest({ body: upsertBudgetBodySchema }),
  upsertBudgetController
);

financeRoutes.get("/products", authorize("shop", "view"), listProductsController);
financeRoutes.post(
  "/products",
  authorize("shop", "create"),
  validateRequest({ body: createProductBodySchema }),
  createProductController
);
financeRoutes.patch(
  "/products/:id",
  authorize("shop", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateProductBodySchema }),
  updateProductController
);

financeRoutes.get("/sales", authorize("shop", "view"), listSalesController);
financeRoutes.post(
  "/sales",
  authorize("shop", "create"),
  validateRequest({ body: createSaleBodySchema }),
  recordSaleController
);

financeRoutes.get(
  "/reports/export",
  authorize("finance", "export"),
  exportFinanceReportController
);
