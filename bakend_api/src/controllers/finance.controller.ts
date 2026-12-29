// Phase 8: Finance & Girls' Scrunchies controller.
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import {
  attachReceipt,
  createProduct,
  createTransaction,
  exportFinanceCsv,
  getFinanceOverview,
  listBudgets,
  listProducts,
  listSales,
  listTransactions,
  recordScrunchieSale,
  updateProduct,
  updateTransaction,
  upsertBudget,
} from "../services/finance.service.js";
import { UnauthorizedError } from "../utils/errors.js";

function requireUser(req: Request) {
  const user = (req as AuthenticatedRequest).user;
  if (!user) throw new UnauthorizedError("Authentication required");
  return user;
}

export async function getFinanceOverviewController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await getFinanceOverview());
  } catch (err) {
    next(err);
  }
}

export async function listTransactionsController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listTransactions() });
  } catch (err) {
    next(err);
  }
}

export async function createTransactionController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await createTransaction(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function updateTransactionController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateTransaction(requireUser(req), String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export async function attachReceiptController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await attachReceipt(requireUser(req), String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export async function listBudgetsController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listBudgets(requireUser(req)) });
  } catch (err) {
    next(err);
  }
}

export async function upsertBudgetController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await upsertBudget(req.body));
  } catch (err) {
    next(err);
  }
}

export async function listProductsController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listProducts() });
  } catch (err) {
    next(err);
  }
}

export async function createProductController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await createProduct(req.body));
  } catch (err) {
    next(err);
  }
}

export async function updateProductController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateProduct(String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export async function listSalesController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listSales() });
  } catch (err) {
    next(err);
  }
}

export async function recordSaleController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await recordScrunchieSale(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function exportFinanceReportController(_req: Request, res: Response, next: NextFunction) {
  try {
    const csv = await exportFinanceCsv();
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="songa-finance-report.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

export const financeController = {
  getFinanceOverviewController,
  listTransactionsController,
  createTransactionController,
  updateTransactionController,
  listBudgetsController,
  upsertBudgetController,
  listProductsController,
  createProductController,
  updateProductController,
  listSalesController,
  recordSaleController,
  exportFinanceReportController,
};
