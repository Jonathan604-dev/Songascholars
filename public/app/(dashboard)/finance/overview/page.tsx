"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  computeCategoryBreakdown,
  computeFinanceTotals,
  getAvailableFinanceYears,
} from "@/features/finance/finance-selectors";
import { brandConfig } from "@/lib/config/brand.config";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatRwf } from "@/lib/utils/formatters";

export default function FinanceOverviewPage() {
  const state = useDemoStore();
  const { transactions, budgets, programs } = state.db;

  const years = React.useMemo(
    () => getAvailableFinanceYears(transactions, budgets),
    [budgets, transactions]
  );
  const [selectedYear, setSelectedYear] = React.useState<string>(() =>
    String(years[0] ?? new Date().getFullYear())
  );

  const yearTxns = React.useMemo(() => {
    if (selectedYear === "all") return transactions;
    return transactions.filter((t) => t.date.startsWith(selectedYear));
  }, [selectedYear, transactions]);

  const totals = React.useMemo(
    () => computeFinanceTotals(yearTxns),
    [yearTxns]
  );
  const incomeByCategory = React.useMemo(
    () => computeCategoryBreakdown(yearTxns, "income"),
    [yearTxns]
  );
  const expensesByCategory = React.useMemo(
    () => computeCategoryBreakdown(yearTxns, "expense"),
    [yearTxns]
  );

  const byProgram = React.useMemo(() => {
    return programs.map((prog) => {
      const pTxns = yearTxns.filter((t) => t.programId === prog.id);
      const pTotals = computeFinanceTotals(pTxns);
      return {
        programId: prog.id,
        programName: prog.name,
        income: pTotals.totalIncome,
        expenses: pTotals.totalExpenses,
        net: pTotals.availableBalance,
      };
    });
  }, [programs, yearTxns]);

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Financial Overview">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-white p-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-[#14265B]">
                Fiscal Year:
              </span>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-36" aria-label="Select fiscal year">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Years</SelectItem>
                  {years.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DemoBadge label="Fictional demonstration data" />
          </div>

          <StatCardRow>
            <StatCard
              label="Income (Selected Year)"
              value={formatRwf(totals.totalIncome)}
              trend={`${incomeByCategory.length} active category streams`}
            />
            <StatCard
              label="Expenses (Selected Year)"
              value={formatRwf(totals.totalExpenses)}
              trend={`${expensesByCategory.length} expense categories`}
            />
            <StatCard
              label="Net Position"
              value={formatRwf(totals.availableBalance)}
              trend="Fictional demonstration data"
            />
            <StatCard
              label="Transactions"
              value={yearTxns.length}
              trend="Income + Expense entries"
            />
          </StatCardRow>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Income by Category"
              description="Donations, Grants, Scrunchies Sales, Event Income, Other"
              height={280}
              isEmpty={incomeByCategory.length === 0}
            >
              <PieChart>
                <Pie
                  data={incomeByCategory}
                  dataKey="amountRwf"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label={({ name }) => String(name ?? "")}
                >
                  {incomeByCategory.map((entry, idx) => (
                    <Cell
                      key={entry.category}
                      fill={
                        brandConfig.chartPalette[
                          idx % brandConfig.chartPalette.length
                        ]
                      }
                    />
                  ))}
                </Pie>
                <ChartTooltip
                  formatter={(value) => formatRwf(Number(value ?? 0))}
                />
              </PieChart>
            </ChartCard>

            <ChartCard
              title="Expenses by Category"
              description="Training Materials, Venue & Logistics, Transport, Stipends, etc."
              height={280}
              isEmpty={expensesByCategory.length === 0}
            >
              <BarChart data={expensesByCategory} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={130}
                  tick={{ fontSize: 11 }}
                />
                <ChartTooltip
                  formatter={(value) => formatRwf(Number(value ?? 0))}
                />
                <Bar
                  dataKey="amountRwf"
                  name="Expenses"
                  fill={brandConfig.colors.brandOrange}
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ChartCard>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Summary by Program</CardTitle>
              <DemoBadge label="Fictional demonstration data" />
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {byProgram.map((row) => (
                <div
                  key={row.programId}
                  className="rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 tabular-nums"
                >
                  <p className="font-bold text-[#14265B]">{row.programName}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-[#64748B]">Income</p>
                      <p className="font-bold text-[#15803D]">
                        {formatRwf(row.income)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Expenses</p>
                      <p className="font-bold text-[#D9702A]">
                        {formatRwf(row.expenses)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Net Balance</p>
                      <p className="font-bold text-[#14265B]">
                        {formatRwf(row.net)}
                      </p>
                    </div>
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
