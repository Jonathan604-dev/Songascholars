import { subDays, subMonths } from "date-fns";
import type { Product, Sale, Transaction } from "@/types";

export function createSeedFinance(now: Date = new Date()): {
  transactions: Transaction[];
  products: Product[];
  sales: Sale[];
} {
  const incomeCategories = [
    "Donations",
    "Grants",
    "Scrunchies Sales",
    "Event Income",
    "Other",
  ];
  const expenseCategories = [
    "Training Materials",
    "Venue and Logistics",
    "Transport",
    "Communications",
    "Equipment",
    "Staff Stipends",
    "Other",
  ];

  // 120 Transactions over 12 months
  const transactions: Transaction[] = [];
  for (let i = 1; i <= 120; i++) {
    const isIncome = i % 3 === 0;
    const monthOffset = (i - 1) % 12;
    const dayOffset = ((i * 3) % 25) + 1;
    const date = subDays(subMonths(now, monthOffset), dayOffset)
      .toISOString()
      .slice(0, 10);
    const programId =
      i % 2 === 0 ? "prg_leadership_academy" : "prg_girls_initiative";
    const category = isIncome
      ? incomeCategories[i % incomeCategories.length]
      : expenseCategories[i % expenseCategories.length];

    const amountRwf = isIncome
      ? 120000 + (i % 7) * 85000
      : 35000 + (i % 9) * 42000;

    transactions.push({
      id: `txn_${String(i).padStart(3, "0")}`,
      type: isIncome ? "income" : "expense",
      category,
      amountRwf,
      date,
      programId,
      reference: `FIN-${now.getFullYear()}-${String(i).padStart(4, "0")}`,
      payeeOrSource: isIncome
        ? `Sample Supporter / Source ${i}`
        : `Sample Kigali Vendor ${i}`,
      approvalStatus:
        !isIncome && i % 10 === 1 ? "pending" : "approved",
      description: `Demo ${category.toLowerCase()} record #${i}`,
      attachments: [],
      recordedBy: "usr_demo_finance",
      isDemo: true,
    });
  }

  // 6 Scrunchie products
  const products: Product[] = [
    {
      id: "prd_001",
      name: "Songa Classic Satin Scrunchie – Midnight Blue",
      colour: "Dark Blue",
      priceRwf: 2500,
      stock: 34,
      status: "available",
      image: "/images/placeholder-program.svg",
    },
    {
      id: "prd_002",
      name: "Songa Warm Sunset Satin Scrunchie",
      colour: "Warm Orange",
      priceRwf: 2500,
      stock: 28,
      status: "available",
      image: "/images/placeholder-program.svg",
    },
    {
      id: "prd_003",
      name: "Songa Kitenge Print Scrunchie – Kigali Sunrise",
      colour: "Blue & Orange Pattern",
      priceRwf: 3000,
      stock: 19,
      status: "available",
      image: "/images/placeholder-program.svg",
    },
    {
      id: "prd_004",
      name: "Songa Velvet Everyday Scrunchie – Ivory",
      colour: "Cream White",
      priceRwf: 2500,
      stock: 6,
      status: "available",
      image: "/images/placeholder-program.svg",
    },
    {
      id: "prd_005",
      name: "Songa Duo Pack (Blue & Orange)",
      colour: "Navy & Orange Set",
      priceRwf: 4500,
      stock: 14,
      status: "available",
      image: "/images/placeholder-program.svg",
    },
    {
      id: "prd_006",
      name: "Songa Limited Kitenge Oversized Scrunchie",
      colour: "Multicolour Print",
      priceRwf: 3500,
      stock: 0,
      status: "out_of_stock",
      image: "/images/placeholder-program.svg",
    },
  ];

  // 60 Sales
  const channels: Sale["channel"][] = ["Event", "Direct", "Online enquiry"];
  const sales: Sale[] = [];
  for (let i = 1; i <= 60; i++) {
    const product = products[(i - 1) % 5];
    sales.push({
      id: `sal_${String(i).padStart(3, "0")}`,
      productId: product.id,
      quantity: (i % 4) + 1,
      unitPriceRwf: product.priceRwf,
      date: subDays(now, i * 3).toISOString().slice(0, 10),
      channel: channels[i % channels.length],
    });
  }

  return { transactions, products, sales };
}
