"use client";

import * as React from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  computeBudgetSummaries,
  computeFinanceTotals,
  computeMonthlyCashflow,
} from "@/features/finance/finance-selectors";
import { useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate, formatRwf } from "@/lib/utils/formatters";

type ReportType =
  | "monthly_summary"
  | "income"
  | "expenses"
  | "budgets"
  | "transactions";

export default function FinanceReportsPage() {
  const state = useDemoStore();
  const { transactions, budgets, programs } = state.db;

  const [reportType, setReportType] =
    React.useState<ReportType>("monthly_summary");
  const [fromDate, setFromDate] = React.useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const rangedTxns = React.useMemo(
    () =>
      transactions
        .filter((t) => (!fromDate || t.date >= fromDate) && (!toDate || t.date <= toDate))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [fromDate, toDate, transactions]
  );

  const totals = React.useMemo(
    () => computeFinanceTotals(rangedTxns),
    [rangedTxns]
  );
  const monthlyRows = React.useMemo(
    () => computeMonthlyCashflow(rangedTxns, 12),
    [rangedTxns]
  );
  const budgetRows = React.useMemo(
    () => computeBudgetSummaries(budgets, programs, rangedTxns),
    [budgets, programs, rangedTxns]
  );

  const handleExport = () => {
    if (reportType === "monthly_summary") {
      exportToCsv("finance-monthly-summary", monthlyRows, [
        { header: "Month", accessor: (r) => r.monthLabel },
        { header: "Income (RWF)", accessor: (r) => r.income },
        { header: "Expenses (RWF)", accessor: (r) => r.expenses },
        { header: "Net (RWF)", accessor: (r) => r.income - r.expenses },
      ]);
    } else if (reportType === "budgets") {
      exportToCsv("finance-program-budgets", budgetRows, [
        { header: "Program", accessor: (r) => r.programName },
        { header: "Year", accessor: (r) => r.budget.year },
        { header: "Allocated (RWF)", accessor: (r) => r.budget.allocatedRwf },
        { header: "Spent (RWF)", accessor: (r) => r.spentRwf },
        { header: "Remaining (RWF)", accessor: (r) => r.remainingRwf },
        { header: "Utilization %", accessor: (r) => `${r.utilizationPct}%` },
      ]);
    } else {
      const subset =
        reportType === "income"
          ? rangedTxns.filter((t) => t.type === "income")
          : reportType === "expenses"
            ? rangedTxns.filter((t) => t.type === "expense")
            : rangedTxns;
      exportToCsv(`finance-${reportType}`, subset, [
        { header: "Date", accessor: (r) => r.date },
        { header: "Type", accessor: (r) => r.type },
        { header: "Category", accessor: (r) => r.category },
        { header: "Payee / Source", accessor: (r) => r.payeeOrSource ?? "" },
        { header: "Amount (RWF)", accessor: (r) => r.amountRwf },
        { header: "Description", accessor: (r) => r.description },
      ]);
    }
    toast.success("Financial report CSV downloaded.");
  };

  const displayTxns =
    reportType === "income"
      ? rangedTxns.filter((t) => t.type === "income")
      : reportType === "expenses"
        ? rangedTxns.filter((t) => t.type === "expense")
        : rangedTxns;

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Financial Reports">
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-end justify-between gap-4 rounded-[10px] border border-[#E5E7EB] bg-white p-4">
            <div className="grid flex-1 gap-4 sm:grid-cols-3">
              <FormField id="rep-type" label="Report Type">
                <Select
                  value={reportType}
                  onValueChange={(v) => setReportType(v as ReportType)}
                >
                  <SelectTrigger id="rep-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly_summary">
                      Monthly Summary
                    </SelectItem>
                    <SelectItem value="income">Income Report</SelectItem>
                    <SelectItem value="expenses">Expenses Report</SelectItem>
                    <SelectItem value="budgets">
                      Program Budget Report
                    </SelectItem>
                    <SelectItem value="transactions">
                      Transaction History
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="rep-from" label="From Date">
                <Input
                  id="rep-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </FormField>

              <FormField id="rep-to" label="To Date">
                <Input
                  id="rep-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </FormField>
            </div>

            <div className="flex flex-wrap gap-2">
              <SecondaryButton type="button" onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Print View
              </SecondaryButton>
              <PrimaryButton type="button" onClick={handleExport}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Export CSV
              </PrimaryButton>
            </div>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB]">
              <div>
                <CardTitle>
                  Songa Scholars Foundation — Financial Statement (
                  {reportType.replace("_", " ")})
                </CardTitle>
                <p className="mt-1 text-xs text-[#64748B]">
                  Period: {formatDate(fromDate)} – {formatDate(toDate)} · Net
                  Balance: {formatRwf(totals.availableBalance)}
                </p>
              </div>
              <DemoBadge label="Fictional demonstration data" />
            </CardHeader>
            <CardContent className="pt-4">
              {reportType === "monthly_summary" && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] text-xs text-[#64748B]">
                        <th className="py-2 pr-4">Month</th>
                        <th className="py-2 pr-4">Income (RWF)</th>
                        <th className="py-2 pr-4">Expenses (RWF)</th>
                        <th className="py-2">Net (RWF)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                      {monthlyRows.map((m) => (
                        <tr key={m.monthKey}>
                          <td className="py-2.5 pr-4 font-medium text-[#14265B]">
                            {m.monthLabel}
                          </td>
                          <td className="py-2.5 pr-4 text-[#15803D]">
                            {formatRwf(m.income)}
                          </td>
                          <td className="py-2.5 pr-4 text-[#B91C1C]">
                            {formatRwf(m.expenses)}
                          </td>
                          <td className="py-2.5 font-semibold text-[#14265B]">
                            {formatRwf(m.income - m.expenses)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {reportType === "budgets" && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] text-xs text-[#64748B]">
                        <th className="py-2 pr-4">Program</th>
                        <th className="py-2 pr-4">Year</th>
                        <th className="py-2 pr-4">Allocated</th>
                        <th className="py-2 pr-4">Spent</th>
                        <th className="py-2 pr-4">Remaining</th>
                        <th className="py-2">Utilization</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                      {budgetRows.map((b) => (
                        <tr key={b.budget.id}>
                          <td className="py-2.5 pr-4 font-semibold text-[#14265B]">
                            {b.programName}
                          </td>
                          <td className="py-2.5 pr-4">{b.budget.year}</td>
                          <td className="py-2.5 pr-4">
                            {formatRwf(b.budget.allocatedRwf)}
                          </td>
                          <td className="py-2.5 pr-4 text-[#D9702A]">
                            {formatRwf(b.spentRwf)}
                          </td>
                          <td className="py-2.5 pr-4 font-semibold">
                            {formatRwf(b.remainingRwf)}
                          </td>
                          <td className="py-2.5 font-bold">
                            {b.utilizationPct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(reportType === "income" ||
                reportType === "expenses" ||
                reportType === "transactions") && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] text-xs text-[#64748B]">
                        <th className="py-2 pr-4">Date</th>
                        <th className="py-2 pr-4">Type</th>
                        <th className="py-2 pr-4">Category</th>
                        <th className="py-2 pr-4">Payee / Source</th>
                        <th className="py-2">Amount (RWF)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                      {displayTxns.slice(0, 60).map((t) => (
                        <tr key={t.id}>
                          <td className="py-2 pr-4">{formatDate(t.date)}</td>
                          <td className="py-2 pr-4 capitalize">{t.type}</td>
                          <td className="py-2 pr-4">{t.category}</td>
                          <td className="py-2 pr-4">
                            {t.payeeOrSource ?? "Demo Record"}
                          </td>
                          <td className="py-2 font-semibold">
                            {formatRwf(t.amountRwf)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
