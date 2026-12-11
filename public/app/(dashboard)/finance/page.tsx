"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Clock,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  QuickActions,
  StatCardRow,
} from "@/components/dashboard/DashboardWidgets";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  computeBudgetSummaries,
  computeFinanceTotals,
  computeMonthlyCashflow,
} from "@/features/finance/finance-selectors";
import { brandConfig } from "@/lib/config/brand.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatRwf } from "@/lib/utils/formatters";

export default function FinanceDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { transactions, budgets, programs } = state.db;

  const totals = React.useMemo(
    () => computeFinanceTotals(transactions),
    [transactions]
  );

  const monthlySeries = React.useMemo(
    () => computeMonthlyCashflow(transactions, 12),
    [transactions]
  );

  const budgetRows = React.useMemo(
    () => computeBudgetSummaries(budgets, programs, transactions),
    [budgets, programs, transactions]
  );

  const recentTransactions = React.useMemo(
    () =>
      [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 8),
    [transactions]
  );

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Finance Officer Dashboard">
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>
                Welcome,{" "}
                {user ? `${user.firstName} ${user.lastName}` : "Finance Officer"}
              </CardTitle>
              <DemoBadge label="Fictional demonstration data" />
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              Monitor foundation income, expenses, program budget utilization,
              and Songa Girls Initiative scrunchies tracking. All figures below
              are fictional demonstration data persisted locally in your browser.
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Total Income (Demo)"
              value={formatRwf(totals.totalIncome)}
              trend="All recorded sample inflows"
              icon={<ArrowDownCircle className="h-5 w-5 text-[#15803D]" />}
            />
            <StatCard
              label="Total Expenses (Demo)"
              value={formatRwf(totals.totalExpenses)}
              trend="All recorded program & ops outflows"
              icon={<ArrowUpCircle className="h-5 w-5 text-[#D9702A]" />}
            />
            <StatCard
              label="Available Balance"
              value={formatRwf(totals.availableBalance)}
              trend="Net demo position"
              icon={<Wallet className="h-5 w-5 text-[#14265B]" />}
            />
            <StatCard
              label="Pending Expenses"
              value={totals.pendingExpensesCount}
              trend="Awaiting Finance review"
              icon={<Clock className="h-5 w-5 text-[#B45309]" />}
            />
          </StatCardRow>

          <QuickActions
            actions={[
              { label: "Record Income", href: "/finance/income" },
              { label: "Record Expense", href: "/finance/expenses" },
              { label: "Program Budgets", href: "/finance/budgets" },
              { label: "Scrunchies Business", href: "/finance/business" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-3">
            <ChartCard
              title="Monthly Income vs. Expenses (12 Months)"
              description="Fictional demonstration data in RWF"
              height={300}
              className="lg:col-span-2"
              isEmpty={monthlySeries.every(
                (m) => m.income === 0 && m.expenses === 0
              )}
            >
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                />
                <ChartTooltip
                  formatter={(value) => formatRwf(Number(value ?? 0))}
                />
                <Legend />
                <Bar
                  dataKey="income"
                  name="Income (RWF)"
                  fill={brandConfig.colors.brandBlue}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="expenses"
                  name="Expenses (RWF)"
                  fill={brandConfig.colors.brandOrange}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartCard>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>Budget Utilization by Program</CardTitle>
                <DemoBadge label="Fictional data" />
              </CardHeader>
              <CardContent className="space-y-5">
                {budgetRows.map((row) => (
                  <div key={row.budget.id} className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#14265B]">
                          {row.programName}
                        </p>
                        <p className="text-[#64748B]">FY {row.budget.year}</p>
                      </div>
                      <Badge
                        variant={
                          row.status === "danger"
                            ? "danger"
                            : row.status === "warning"
                              ? "warning"
                              : "success"
                        }
                      >
                        {row.utilizationPct}%
                      </Badge>
                    </div>
                    <Progress
                      value={Math.min(100, row.utilizationPct)}
                      className={cn(
                        row.status === "danger"
                          ? "[&>div]:bg-[#B91C1C]"
                          : row.status === "warning"
                            ? "[&>div]:bg-[#B45309]"
                            : "[&>div]:bg-[#14265B]"
                      )}
                    />
                    <div className="flex justify-between text-[#64748B] tabular-nums">
                      <span>Spent: {formatRwf(row.spentRwf)}</span>
                      <span>Cap: {formatRwf(row.budget.allocatedRwf)}</span>
                    </div>
                  </div>
                ))}
                <Link
                  href="/finance/budgets"
                  className="inline-block text-xs font-semibold text-[#D9702A] hover:underline"
                >
                  Manage Program Allocations →
                </Link>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent Transactions (Fictional demonstration data)</CardTitle>
              <Link
                href="/finance/transactions"
                className="text-xs font-semibold text-[#14265B] hover:text-[#EF863E]"
              >
                View full ledger →
              </Link>
            </CardHeader>
            <CardContent className="divide-y divide-[#E5E7EB]">
              {recentTransactions.map((txn) => (
                <div
                  key={txn.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#14265B]">
                      {txn.category} · {txn.payeeOrSource ?? "Demo Record"}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {formatDate(txn.date)} · {txn.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    {txn.approvalStatus && (
                      <StatusBadge status={txn.approvalStatus} />
                    )}
                    <span
                      className={cn(
                        "font-bold",
                        txn.type === "income"
                          ? "text-[#15803D]"
                          : "text-[#B91C1C]"
                      )}
                    >
                      {txn.type === "income" ? "+" : "-"}
                      {formatRwf(txn.amountRwf)}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
