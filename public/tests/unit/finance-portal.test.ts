import { beforeEach, describe, expect, it } from "vitest";
import {
  computeBudgetSummaries,
  computeFinanceTotals,
  computeScrunchiesSummary,
} from "@/features/finance/finance-selectors";
import { financeService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 10 finance portal & scrunchies business workflows", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore.getState().switchDemoRole("finance", "usr_demo_finance");
  });

  it("records income and expense transactions and updates totals and approval status", async () => {
    const before = computeFinanceTotals(
      useDemoStore.getState().db.transactions
    );

    await financeService.recordTransaction(
      {
        type: "income",
        category: "Grants",
        amountRwf: 500000,
        date: "2027-01-15",
        programId: "prg_leadership_academy",
        payeeOrSource: "Demo Partner Grant",
        description: "Test cohort support grant",
        attachments: [],
        recordedBy: "usr_demo_finance",
      },
      "usr_demo_finance"
    );

    const pendingExp = await financeService.recordTransaction(
      {
        type: "expense",
        category: "Training Materials",
        amountRwf: 100000,
        date: "2027-01-16",
        programId: "prg_leadership_academy",
        payeeOrSource: "Kigali Stationery Ltd",
        approvalStatus: "pending",
        description: "Notebooks & pens",
        attachments: [],
        recordedBy: "usr_demo_finance",
      },
      "usr_demo_finance"
    );

    const after = computeFinanceTotals(useDemoStore.getState().db.transactions);
    expect(after.totalIncome).toBe(before.totalIncome + 500000);
    expect(after.totalExpenses).toBe(before.totalExpenses + 100000);
    expect(after.availableBalance).toBe(before.availableBalance + 400000);
    expect(after.pendingExpensesCount).toBe(before.pendingExpensesCount + 1);

    await financeService.updateExpenseApproval(
      pendingExp.id,
      "approved",
      "usr_demo_finance"
    );
    const updatedTxn = useDemoStore
      .getState()
      .db.transactions.find((t) => t.id === pendingExp.id);
    expect(updatedTxn?.approvalStatus).toBe("approved");
  });

  it("updates budget allocations and recalculates utilization thresholds", async () => {
    const budget = useDemoStore.getState().db.budgets[0]!;
    await financeService.updateBudgetAllocation(
      budget.id,
      20000000,
      "usr_demo_finance"
    );

    const db = useDemoStore.getState().db;
    const summaries = computeBudgetSummaries(
      db.budgets,
      db.programs,
      db.transactions
    );
    const updated = summaries.find((s) => s.budget.id === budget.id)!;
    expect(updated.budget.allocatedRwf).toBe(20000000);
    expect(updated.remainingRwf).toBe(20000000 - updated.spentRwf);
  });

  it("decrements scrunchies stock on sale, marks out_of_stock at 0, and records business expense", async () => {
    const targetProduct = useDemoStore
      .getState()
      .db.products.find((p) => p.stock > 0)!;
    const initialStock = targetProduct.stock;
    const txCountBefore = useDemoStore.getState().db.transactions.length;

    await financeService.recordSale(
      {
        productId: targetProduct.id,
        quantity: initialStock,
        unitPriceRwf: targetProduct.priceRwf,
        date: "2027-01-20",
        channel: "Event",
      },
      "usr_demo_finance"
    );

    const updatedProduct = useDemoStore
      .getState()
      .db.products.find((p) => p.id === targetProduct.id)!;
    expect(updatedProduct.stock).toBe(0);
    expect(updatedProduct.status).toBe("out_of_stock");
    expect(useDemoStore.getState().db.transactions.length).toBe(
      txCountBefore + 1
    );

    await financeService.recordBusinessExpense(
      {
        amountRwf: 25000,
        date: "2027-01-21",
        category: "Training Materials",
        payeeOrSource: "Nyamirambo Fabrics",
        description: "Elastic & satin rolls",
      },
      "usr_demo_finance"
    );

    const db = useDemoStore.getState().db;
    const scrunchiesSummary = computeScrunchiesSummary(
      db.products,
      db.sales,
      db.transactions
    );
    expect(scrunchiesSummary.businessExpenses).toBeGreaterThanOrEqual(25000);
    expect(scrunchiesSummary.outOfStockProducts.length).toBeGreaterThanOrEqual(
      2
    );
  });
});
