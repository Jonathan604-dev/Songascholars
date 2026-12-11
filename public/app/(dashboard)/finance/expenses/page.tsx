"use client";

import * as React from "react";
import { Check, Download, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FileUploadSimulated } from "@/components/forms/FileUploadSimulated";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EXPENSE_CATEGORIES } from "@/features/finance/finance-selectors";
import { financeService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate, formatRwf } from "@/lib/utils/formatters";
import type { Transaction, UploadedDocument } from "@/types";

export default function FinanceExpensesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { transactions, programs } = state.db;

  const [query, setQuery] = React.useState("");
  const [catFilter, setCatFilter] = React.useState<string[]>([]);
  const [approvalFilter, setApprovalFilter] = React.useState<string[]>([]);
  const [open, setOpen] = React.useState(false);

  const [category, setCategory] = React.useState<string>(EXPENSE_CATEGORIES[0]);
  const [programId, setProgramId] = React.useState(
    programs[0]?.id ?? "prg_leadership_academy"
  );
  const [date, setDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [amountRwf, setAmountRwf] = React.useState("45000");
  const [payeeOrSource, setPayeeOrSource] = React.useState("");
  const [approvalStatus, setApprovalStatus] = React.useState<
    "pending" | "approved"
  >("pending");
  const [description, setDescription] = React.useState("");
  const [attachments, setAttachments] = React.useState<UploadedDocument[]>([]);
  const [saving, setSaving] = React.useState(false);

  const expenseRows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions
      .filter((t) => t.type === "expense")
      .filter((t) =>
        catFilter.length > 0 ? catFilter.includes(t.category) : true
      )
      .filter((t) =>
        approvalFilter.length > 0
          ? approvalFilter.includes(t.approvalStatus ?? "approved")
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
  }, [approvalFilter, catFilter, query, transactions]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const numericAmount = Number(amountRwf);
    if (!numericAmount || numericAmount <= 0 || !payeeOrSource.trim()) {
      toast.error("Payee name and positive RWF amount are required.");
      return;
    }
    setSaving(true);
    try {
      await financeService.recordTransaction(
        {
          type: "expense",
          category,
          amountRwf: numericAmount,
          date,
          programId,
          reference: `EXP-${Date.now().toString().slice(-5)}`,
          payeeOrSource: payeeOrSource.trim(),
          approvalStatus,
          description: description.trim() || `${category} demo expense`,
          attachments,
          recordedBy: user.id,
        },
        user.id
      );
      toast.success("Demo expense recorded.");
      setPayeeOrSource("");
      setDescription("");
      setAttachments([]);
      setOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save expense."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (txn: Transaction) => {
    if (!user) return;
    await financeService.updateExpenseApproval(txn.id, "approved", user.id);
    toast.success("Expense marked as approved (demo).");
  };

  const handleExport = () => {
    exportToCsv("finance-expenses", expenseRows, [
      { header: "Date", accessor: (r) => r.date },
      { header: "Category", accessor: (r) => r.category },
      { header: "Payee", accessor: (r) => r.payeeOrSource ?? "" },
      {
        header: "Program",
        accessor: (r) =>
          programs.find((p) => p.id === r.programId)?.name ?? "General",
      },
      { header: "Approval", accessor: (r) => r.approvalStatus ?? "approved" },
      { header: "Amount (RWF)", accessor: (r) => r.amountRwf },
      { header: "Description", accessor: (r) => r.description },
    ]);
    toast.success("Expenses CSV downloaded.");
  };

  const columns: ColumnDef<Transaction>[] = [
    {
      accessorKey: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.date),
    },
    {
      accessorKey: "category",
      header: "Category",
      cell: ({ row }) => <Badge variant="neutral">{row.original.category}</Badge>,
    },
    {
      accessorKey: "payeeOrSource",
      header: "Payee & Program",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">
            {row.original.payeeOrSource ?? "Demo Vendor"}
          </p>
          <p className="text-xs text-[#64748B]">
            {programs.find((p) => p.id === row.original.programId)?.shortName ??
              "General"}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "approvalStatus",
      header: "Approval (Demo)",
      cell: ({ row }) => (
        <StatusBadge status={row.original.approvalStatus ?? "approved"} />
      ),
    },
    {
      accessorKey: "amountRwf",
      header: "Amount",
      cell: ({ row }) => (
        <span className="font-bold text-[#B91C1C] tabular-nums">
          -{formatRwf(row.original.amountRwf)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) =>
        row.original.approvalStatus === "pending" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleApprove(row.original)}
          >
            <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Approve
          </Button>
        ) : (
          <span className="text-xs text-[#64748B]">Approved</span>
        ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Expense Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <DemoBadge label="Fictional demonstration data" />
              <span className="text-xs text-[#64748B]">
                {expenseRows.length} expense records
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton type="button" onClick={handleExport}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Export CSV
              </SecondaryButton>
              <PrimaryButton type="button" onClick={() => setOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Record Expense
              </PrimaryButton>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search payee, reference, description..."
            />
            <FilterDropdown
              label="Category"
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
              selected={catFilter}
              onChange={setCatFilter}
            />
            <FilterDropdown
              label="Approval"
              options={[
                { value: "pending", label: "Pending (Demo)" },
                { value: "approved", label: "Approved (Demo)" },
              ]}
              selected={approvalFilter}
              onChange={setApprovalFilter}
            />
          </div>

          <DataTable
            data={expenseRows}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No expense records match"
            emptyDescription="Adjust filters or log a new demonstration expense."
          />

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Record Expense (Demo)</DialogTitle>
                <DialogDescription>
                  Assign an expense to a Songa program with simulated receipt
                  metadata.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="exp-cat" label="Category" required>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger id="exp-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXPENSE_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="exp-prog" label="Program Assignment" required>
                    <Select value={programId} onValueChange={setProgramId}>
                      <SelectTrigger id="exp-prog">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {programs.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="exp-date" label="Date" required>
                    <Input
                      id="exp-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="exp-amt" label="Amount (RWF)" required>
                    <Input
                      id="exp-amt"
                      type="number"
                      min={1}
                      value={amountRwf}
                      onChange={(e) => setAmountRwf(e.target.value)}
                      required
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="exp-payee" label="Payee / Vendor" required>
                    <Input
                      id="exp-payee"
                      value={payeeOrSource}
                      onChange={(e) => setPayeeOrSource(e.target.value)}
                      placeholder="e.g. Kigali Print Hub"
                      required
                    />
                  </FormField>
                  <FormField id="exp-app" label="Demo Approval Status">
                    <Select
                      value={approvalStatus}
                      onValueChange={(v) =>
                        setApprovalStatus(v as "pending" | "approved")
                      }
                    >
                      <SelectTrigger id="exp-app">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">Pending – demo</SelectItem>
                        <SelectItem value="approved">
                          Approved – demo
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField id="exp-desc" label="Description">
                  <Textarea
                    id="exp-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What was purchased or reimbursed..."
                  />
                </FormField>

                <FormField id="exp-file" label="Simulated Receipt Attachment">
                  <FileUploadSimulated
                    ownerId={user?.id ?? "usr_demo_finance"}
                    category="Receipt"
                    documents={attachments}
                    onChange={setAttachments}
                    maxFiles={2}
                  />
                </FormField>

                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Recording..." : "Save Expense"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
