import { format, subMonths } from "date-fns";
import type { Budget, Product, Program, Sale, Transaction } from "@/types";

export const INCOME_CATEGORIES = [
  "Donations",
  "Grants",
  "Scrunchies Sales",
  "Event Income",
  "Other",
] as const;

export const EXPENSE_CATEGORIES = [
  "Training Materials",
  "Venue and Logistics",
  "Transport",
  "Communications",
  "Equipment",
  "Staff Stipends",
  "Other",
] as const;

export function getAvailableFinanceYears(
  transactions: Transaction[],
  budgets: Budget[]
): number[] {
  const years = new Set<number>();
  for (const t of transactions) {
    const y = Number(t.date.slice(0, 4));
    if (Number.isFinite(y) && y > 2000) years.add(y);
  }
  for (const b of budgets) {
    years.add(b.year);
  }
  if (years.size === 0) years.add(new Date().getFullYear());
  return Array.from(years).sort((a, b) => b - a);
}

export function computeFinanceTotals(transactions: Transaction[]) {
  let totalIncome = 0;
  let totalExpenses = 0;
  let pendingExpensesCount = 0;

  for (const t of transactions) {
    if (t.type === "income") {
      totalIncome += t.amountRwf;
    } else {
      totalExpenses += t.amountRwf;
      if (t.approvalStatus === "pending") {
        pendingExpensesCount += 1;
      }
    }
  }

  return {
    totalIncome,
    totalExpenses,
    availableBalance: totalIncome - totalExpenses,
    pendingExpensesCount,
  };
}

export function computeMonthlyCashflow(
  transactions: Transaction[],
  monthsCount = 12,
  referenceDate: Date = new Date()
) {
  const buckets: Array<{
    monthKey: string;
    monthLabel: string;
    income: number;
    expenses: number;
  }> = [];

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = subMonths(referenceDate, i);
    buckets.push({
      monthKey: format(d, "yyyy-MM"),
      monthLabel: format(d, "MMM yy"),
      income: 0,
      expenses: 0,
    });
  }

  const byKey = new Map(buckets.map((b) => [b.monthKey, b]));
  for (const t of transactions) {
    const key = t.date.slice(0, 7);
    const bucket = byKey.get(key);
    if (!bucket) continue;
    if (t.type === "income") {
      bucket.income += t.amountRwf;
    } else {
      bucket.expenses += t.amountRwf;
    }
  }

  return buckets;
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  type: "income" | "expense"
) {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== type) continue;
    totals.set(t.category, (totals.get(t.category) ?? 0) + t.amountRwf);
  }
  return Array.from(totals.entries())
    .map(([category, amountRwf]) => ({ category, amountRwf }))
    .sort((a, b) => b.amountRwf - a.amountRwf);
}

export interface BudgetSummaryRow {
  budget: Budget;
  programName: string;
  spentRwf: number;
  remainingRwf: number;
  utilizationPct: number;
  status: "healthy" | "warning" | "danger";
}

export function computeBudgetSummaries(
  budgets: Budget[],
  programs: Program[],
  transactions: Transaction[]
): BudgetSummaryRow[] {
  return budgets.map((budget) => {
    const prog = programs.find((p) => p.id === budget.programId);
    const spentRwf = transactions
      .filter(
        (t) =>
          t.type === "expense" &&
          t.programId === budget.programId &&
          t.date.startsWith(String(budget.year))
      )
      .reduce((acc, t) => acc + t.amountRwf, 0);
    const remainingRwf = budget.allocatedRwf - spentRwf;
    const utilizationPct =
      budget.allocatedRwf > 0
        ? Math.round((spentRwf / budget.allocatedRwf) * 100)
        : 0;
    const status =
      utilizationPct >= 100
        ? "danger"
        : utilizationPct >= 80
          ? "warning"
          : "healthy";
    return {
      budget,
      programName: prog?.name ?? "Unknown Program",
      spentRwf,
      remainingRwf,
      utilizationPct,
      status,
    };
  });
}

export function computeScrunchiesSummary(
  products: Product[],
  sales: Sale[],
  transactions: Transaction[]
) {
  const unitsSold = sales.reduce((acc, s) => acc + s.quantity, 0);
  const salesRevenue = sales.reduce(
    (acc, s) => acc + s.quantity * s.unitPriceRwf,
    0
  );
  const businessExpensesList = transactions.filter(
    (t) =>
      t.type === "expense" &&
      (t.reference === "SCRUNCHIES-EXP" ||
        t.description.includes("[Scrunchies Business]"))
  );
  const businessExpenses = businessExpensesList.reduce(
    (acc, t) => acc + t.amountRwf,
    0
  );
  const netMarginRwf = salesRevenue - businessExpenses;
  const lowStockProducts = products.filter((p) => p.stock > 0 && p.stock <= 10);
  const outOfStockProducts = products.filter((p) => p.stock === 0);

  return {
    unitsSold,
    salesRevenue,
    businessExpenses,
    businessExpensesList,
    netMarginRwf,
    lowStockProducts,
    outOfStockProducts,
  };
}
