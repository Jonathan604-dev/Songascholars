import { useDemoStore } from "@/lib/store/demo-store";
import { simulateLatency } from "./service-utils";
import type { Product, Sale, Transaction } from "@/types";

export const financeService = {
  async recordTransaction(
    input: Omit<Transaction, "id" | "isDemo">,
    actorId: string
  ): Promise<Transaction> {
    await simulateLatency();
    if (!Number.isFinite(input.amountRwf) || input.amountRwf <= 0) {
      throw new Error("Amount must be greater than RWF 0.");
    }
    const created: Transaction = {
      ...input,
      id: `txn_${Date.now()}`,
      isDemo: true,
    };

    useDemoStore.getState().updateDb((db) => {
      const nextTransactions = [created, ...db.transactions];
      const nextNotifications = [...db.notifications];

      // Check budget threshold when recording an expense linked to a program
      if (created.type === "expense" && created.programId) {
        const year = Number(created.date.slice(0, 4)) || new Date().getFullYear();
        const budget = db.budgets.find(
          (b) => b.programId === created.programId && b.year === year
        );
        if (budget && budget.allocatedRwf > 0) {
          const spent = nextTransactions
            .filter(
              (t) =>
                t.type === "expense" &&
                t.programId === created.programId &&
                t.date.startsWith(String(year))
            )
            .reduce((sum, t) => sum + t.amountRwf, 0);
          const pct = Math.round((spent / budget.allocatedRwf) * 100);
          if (pct >= 80) {
            const progName =
              db.programs.find((p) => p.id === created.programId)?.name ??
              "Program";
            nextNotifications.unshift({
              id: `ntf_${Date.now()}`,
              userId: "usr_demo_manager",
              title:
                pct >= 100
                  ? `Budget exceeded: ${progName}`
                  : `Budget alert (${pct}%): ${progName}`,
              body: `Demo finance alert: recorded ${year} expenses reached ${pct}% of allocated budget.`,
              category: "Finance",
              read: false,
              createdAt: new Date().toISOString(),
              link: "/manager/budgets",
            });
          }
        }
      }

      return {
        ...db,
        transactions: nextTransactions,
        notifications: nextNotifications,
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "finance",
            timestamp: new Date().toISOString(),
            description: `Recorded demo ${created.type} of RWF ${created.amountRwf.toLocaleString()} (${created.category})`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });

    return created;
  },

  async updateExpenseApproval(
    transactionId: string,
    approvalStatus: "pending" | "approved",
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      transactions: db.transactions.map((t) =>
        t.id === transactionId ? { ...t, approvalStatus } : t
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: approvalStatus === "approved" ? "approve" : "edit",
          module: "finance",
          timestamp: new Date().toISOString(),
          description: `Marked demo expense ${transactionId} as ${approvalStatus}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async attachDocumentToTransaction(
    transactionId: string,
    doc: Transaction["attachments"][number],
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      transactions: db.transactions.map((t) =>
        t.id === transactionId
          ? { ...t, attachments: [...t.attachments, doc] }
          : t
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "finance",
          timestamp: new Date().toISOString(),
          description: `Attached simulated document "${doc.name}" to transaction ${transactionId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async updateBudgetAllocation(
    budgetId: string,
    allocatedRwf: number,
    actorId: string
  ): Promise<void> {
    await simulateLatency();
    if (!Number.isFinite(allocatedRwf) || allocatedRwf < 0) {
      throw new Error("Allocated budget cannot be negative.");
    }
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      budgets: db.budgets.map((b) =>
        b.id === budgetId ? { ...b, allocatedRwf } : b
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "budgets",
          timestamp: new Date().toISOString(),
          description: `Updated budget ${budgetId} allocation to RWF ${allocatedRwf.toLocaleString()}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async saveProduct(
    input: Omit<Product, "id"> & { id?: string },
    actorId: string
  ): Promise<Product> {
    await simulateLatency();
    const stock = Math.max(0, Math.round(input.stock));
    const status: Product["status"] =
      stock === 0 ? "out_of_stock" : input.status;
    let saved: Product | null = null;

    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const products = db.products.map((p) => {
          if (p.id !== input.id) return p;
          saved = { ...p, ...input, stock, status };
          return saved;
        });
        return {
          ...db,
          products,
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              userId: actorId,
              action: "edit",
              module: "shop",
              timestamp: new Date().toISOString(),
              description: `Updated scrunchies product "${input.name}"`,
              status: "success" as const,
            },
            ...db.auditLogs,
          ],
        };
      }

      saved = {
        ...input,
        id: `prd_${Date.now()}`,
        stock,
        status,
      };
      return {
        ...db,
        products: [saved, ...db.products],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "shop",
            timestamp: new Date().toISOString(),
            description: `Added scrunchies product "${saved.name}"`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });

    if (!saved) throw new Error("Failed to save product.");
    return saved;
  },

  async recordSale(
    input: Omit<Sale, "id">,
    actorId?: string
  ): Promise<Sale> {
    await simulateLatency();
    const db = useDemoStore.getState().db;
    const product = db.products.find((p) => p.id === input.productId);
    if (!product) throw new Error("Product not found.");
    if (input.quantity <= 0) {
      throw new Error("Quantity must be at least 1.");
    }
    if (product.stock < input.quantity) {
      throw new Error(
        `Insufficient demo stock for ${product.name} (${product.stock} available).`
      );
    }

    const sale: Sale = { ...input, id: `sal_${Date.now()}` };
    const actor =
      actorId ?? useDemoStore.getState().session?.userId ?? "usr_demo_finance";

    useDemoStore.getState().updateDb((prev) => {
      const products = prev.products.map((p) => {
        if (p.id !== input.productId) return p;
        const nextStock = Math.max(0, p.stock - input.quantity);
        return {
          ...p,
          stock: nextStock,
          status: nextStock === 0 ? ("out_of_stock" as const) : p.status,
        };
      });

      const incomeTxn: Transaction = {
        id: `txn_${Date.now()}`,
        type: "income",
        category: "Scrunchies Sales",
        amountRwf: input.quantity * input.unitPriceRwf,
        date: input.date,
        programId: "prg_girls_initiative",
        reference: `SCR-${sale.id.slice(-6).toUpperCase()}`,
        payeeOrSource: `${input.channel} Order (${product.name})`,
        description: `Demo scrunchie sale: ${input.quantity} × ${product.name}`,
        attachments: [],
        recordedBy: actor,
        isDemo: true,
      };

      return {
        ...prev,
        products,
        sales: [sale, ...prev.sales],
        transactions: [incomeTxn, ...prev.transactions],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actor,
            action: "create",
            module: "shop",
            timestamp: new Date().toISOString(),
            description: `Recorded scrunchie sale: ${input.quantity} × ${product.name} (${input.channel})`,
            status: "success" as const,
          },
          ...prev.auditLogs,
        ],
      };
    });

    return sale;
  },

  async recordBusinessExpense(
    input: {
      amountRwf: number;
      date: string;
      category: string;
      payeeOrSource: string;
      description: string;
    },
    actorId: string
  ): Promise<Transaction> {
    return this.recordTransaction(
      {
        type: "expense",
        category: input.category,
        amountRwf: input.amountRwf,
        date: input.date,
        programId: "prg_girls_initiative",
        reference: "SCRUNCHIES-EXP",
        payeeOrSource: input.payeeOrSource,
        approvalStatus: "approved",
        description: `[Scrunchies Business] ${input.description}`,
        attachments: [],
        recordedBy: actorId,
      },
      actorId
    );
  },

  async listProducts(): Promise<Product[]> {
    await simulateLatency();
    return useDemoStore.getState().db.products;
  },
};
