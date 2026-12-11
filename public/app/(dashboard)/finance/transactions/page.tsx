"use client";

import * as React from "react";
import { Download, Paperclip } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from "@/features/finance/finance-selectors";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate, formatRwf } from "@/lib/utils/formatters";
import type { Transaction } from "@/types";

export default function FinanceTransactionsPage() {
  const state = useDemoStore();
  const { transactions, programs } = state.db;

  const [query, setQuery] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<string[]>([]);
  const [catFilter, setCatFilter] = React.useState<string[]>([]);
  const [programFilter, setProgramFilter] = React.useState<string[]>([]);

  const allCategories = React.useMemo(
    () => Array.from(new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES])),
    []
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions
      .filter((t) => (typeFilter.length > 0 ? typeFilter.includes(t.type) : true))
      .filter((t) =>
        catFilter.length > 0 ? catFilter.includes(t.category) : true
      )
      .filter((t) =>
        programFilter.length > 0
          ? programFilter.includes(t.programId ?? "general")
          : true
      )
      .filter((t) => {
        if (!q) return true;
        return (
          t.category.toLowerCase().includes(q) ||
          (t.payeeOrSource ?? "").toLowerCase().includes(q) ||
          (t.reference ?? "").toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [catFilter, programFilter, query, transactions, typeFilter]);

  const handleExport = () => {
    exportToCsv("finance-transactions", filtered, [
      { header: "Date", accessor: (r) => r.date },
      { header: "Type", accessor: (r) => r.type },
      { header: "Category", accessor: (r) => r.category },
      { header: "Payee / Source", accessor: (r) => r.payeeOrSource ?? "" },
      { header: "Reference", accessor: (r) => r.reference ?? "" },
      {
        header: "Program",
        accessor: (r) =>
          programs.find((p) => p.id === r.programId)?.name ?? "General",
      },
      { header: "Amount (RWF)", accessor: (r) => r.amountRwf },
      { header: "Approval", accessor: (r) => r.approvalStatus ?? "approved" },
      { header: "Description", accessor: (r) => r.description },
    ]);
    toast.success("Combined transaction ledger exported as CSV.");
  };

  const columns: ColumnDef<Transaction>[] = [
    {
      accessorKey: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.date),
    },
    {
      accessorKey: "type",
      header: "Type",
      cell: ({ row }) => (
        <Badge variant={row.original.type === "income" ? "success" : "orange"}>
          {row.original.type}
        </Badge>
      ),
    },
    {
      accessorKey: "category",
      header: "Category",
    },
    {
      accessorKey: "payeeOrSource",
      header: "Payee / Source",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">
            {row.original.payeeOrSource ?? "Demo Entry"}
          </p>
          <p className="text-xs text-[#64748B]">
            {row.original.reference ?? "—"}
          </p>
        </div>
      ),
    },
    {
      id: "program",
      header: "Program",
      accessorFn: (row) =>
        programs.find((p) => p.id === row.programId)?.shortName ?? "General",
    },
    {
      accessorKey: "approvalStatus",
      header: "Status",
      cell: ({ row }) =>
        row.original.type === "expense" ? (
          <StatusBadge status={row.original.approvalStatus ?? "approved"} />
        ) : (
          <StatusBadge status="completed" />
        ),
    },
    {
      accessorKey: "amountRwf",
      header: "Amount (RWF)",
      cell: ({ row }) => (
        <span
          className={cn(
            "font-bold tabular-nums",
            row.original.type === "income"
              ? "text-[#15803D]"
              : "text-[#B91C1C]"
          )}
        >
          {row.original.type === "income" ? "+" : "-"}
          {formatRwf(row.original.amountRwf)}
        </span>
      ),
    },
    {
      id: "files",
      header: "Files",
      cell: ({ row }) =>
        row.original.attachments.length > 0 ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#14265B]">
            <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
            {row.original.attachments.length}
          </span>
        ) : (
          <span className="text-xs text-[#64748B]">—</span>
        ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Combined Transaction Ledger">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <DemoBadge label="Fictional demonstration data" />
              <span className="text-xs text-[#64748B]">
                Showing {filtered.length} of {transactions.length} records
              </span>
            </div>
            <SecondaryButton type="button" onClick={handleExport}>
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Export CSV
            </SecondaryButton>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search payee, reference, description..."
            />
            <FilterDropdown
              label="Type"
              options={[
                { value: "income", label: "Income" },
                { value: "expense", label: "Expense" },
              ]}
              selected={typeFilter}
              onChange={setTypeFilter}
            />
            <FilterDropdown
              label="Category"
              options={allCategories.map((c) => ({ value: c, label: c }))}
              selected={catFilter}
              onChange={setCatFilter}
            />
            <FilterDropdown
              label="Program"
              options={[
                ...programs.map((p) => ({ value: p.id, label: p.shortName })),
                { value: "general", label: "General" },
              ]}
              selected={programFilter}
              onChange={setProgramFilter}
            />
          </div>

          <DataTable
            data={filtered}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No matching transactions"
            emptyDescription="Try clearing some filters to inspect all demonstration entries."
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
