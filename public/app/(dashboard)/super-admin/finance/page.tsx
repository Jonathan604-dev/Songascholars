"use client";

import * as React from "react";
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
import { StatCardRow } from "@/components/dashboard/DashboardWidgets";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  computeBudgetSummaries,
  computeFinanceTotals,
  computeMonthlyCashflow,
} from "@/features/finance/finance-selectors";
import { brandConfig } from "@/lib/config/brand.config";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatRwf } from "@/lib/utils/formatters";

export default function SuperAdminFinancePage() {
  const state = useDemoStore();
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

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell
        role="super_admin"
        pageTitle="Financial Overview (Executive)"
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3]/70 p-4 text-xs text-[#14265B]">
            <span>
              Organization-wide demo ledger and program budget visibility across
              the Finance Officer module.
            </span>
            <DemoBadge label="Fictional demonstration data" />
          </div>

          <StatCardRow>
            <StatCard
              label="Total Income (Demo)"
              value={formatRwf(totals.totalIncome)}
            />
            <StatCard
              label="Total Expenses (Demo)"
              value={formatRwf(totals.totalExpenses)}
            />
            <StatCard
              label="Net Balance"
              value={formatRwf(totals.availableBalance)}
            />
            <StatCard
              label="Pending Approvals"
              value={totals.pendingExpensesCount}
            />
          </StatCardRow>

          <ChartCard
            title="12-Month Cashflow Overview"
            description="Fictional demonstration data in RWF"
            height={280}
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
                name="Income"
                fill={brandConfig.colors.brandBlue}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="expenses"
                name="Expenses"
                fill={brandConfig.colors.brandOrange}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ChartCard>

          <Card>
            <CardHeader>
              <CardTitle>Program Budget Health</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {budgetRows.map((row) => (
                <div
                  key={row.budget.id}
                  className="space-y-2 rounded-[10px] border border-[#E5E7EB] p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#14265B]">
                      {row.programName} ({row.budget.year})
                    </span>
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
                          : "[&>div]:bg-[#15803D]"
                    )}
                  />
                  <div className="flex justify-between text-[#64748B] tabular-nums">
                    <span>Spent: {formatRwf(row.spentRwf)}</span>
                    <span>Remaining: {formatRwf(row.remainingRwf)}</span>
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
