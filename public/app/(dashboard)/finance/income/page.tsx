"use client";

import * as React from "react";
import { Download, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FileUploadSimulated } from "@/components/forms/FileUploadSimulated";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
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
import { INCOME_CATEGORIES } from "@/features/finance/finance-selectors";
import { financeService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate, formatRwf } from "@/lib/utils/formatters";
import type { Transaction, UploadedDocument } from "@/types";

export default function FinanceIncomePage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { transactions, programs } = state.db;

  const [query, setQuery] = React.useState("");
  const [catFilter, setCatFilter] = React.useState<string[]>([]);
  const [open, setOpen] = React.useState(false);

  const [category, setCategory] = React.useState<string>(INCOME_CATEGORIES[0]);
  const [programId, setProgramId] = React.useState(
    programs[0]?.id ?? "prg_leadership_academy"
  );
  const [date, setDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [amountRwf, setAmountRwf] = React.useState("150000");
  const [payeeOrSource, setPayeeOrSource] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [attachments, setAttachments] = React.useState<UploadedDocument[]>([]);
  const [saving, setSaving] = React.useState(false);

  const incomeRows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions
      .filter((t) => t.type === "income")
      .filter((t) =>
        catFilter.length > 0 ? catFilter.includes(t.category) : true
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
  }, [catFilter, query, transactions]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const numericAmount = Number(amountRwf);
    if (!numericAmount || numericAmount <= 0 || !payeeOrSource.trim()) {
      toast.error("Source name and a positive RWF amount are required.");
      return;
    }
    setSaving(true);
    try {
      await financeService.recordTransaction(
        {
          type: "income",
          category,
          amountRwf: numericAmount,
          date,
          programId: programId === "general" ? undefined : programId,
          reference: reference.trim() || `INC-${Date.now().toString().slice(-5)}`,
          payeeOrSource: payeeOrSource.trim(),
          description: description.trim() || `${category} demo income record`,
          attachments,
          recordedBy: user.id,
        },
        user.id
      );
      toast.success("Demo income entry recorded.");
      setPayeeOrSource("");
      setReference("");
      setDescription("");
      setAttachments([]);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save income.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToCsv("finance-income", incomeRows, [
      { header: "Date", accessor: (r) => r.date },
      { header: "Category", accessor: (r) => r.category },
      { header: "Source", accessor: (r) => r.payeeOrSource ?? "" },
      { header: "Reference", accessor: (r) => r.reference ?? "" },
      { header: "Amount (RWF)", accessor: (r) => r.amountRwf },
      { header: "Description", accessor: (r) => r.description },
    ]);
    toast.success("Income ledger CSV downloaded.");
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
      cell: ({ row }) => <Badge variant="info">{row.original.category}</Badge>,
    },
    {
      accessorKey: "payeeOrSource",
      header: "Source / Supporter",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">
            {row.original.payeeOrSource ?? "Demo Supporter"}
          </p>
          <p className="text-xs text-[#64748B]">
            Ref: {row.original.reference ?? "—"}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "description",
      header: "Description",
      cell: ({ row }) => (
        <span className="text-xs text-[#1E293B]">
          {row.original.description}
        </span>
      ),
    },
    {
      accessorKey: "amountRwf",
      header: "Amount",
      cell: ({ row }) => (
        <span className="font-bold text-[#15803D] tabular-nums">
          +{formatRwf(row.original.amountRwf)}
        </span>
      ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Income Records">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <DemoBadge label="Fictional demonstration data" />
              <span className="text-xs text-[#64748B]">
                {incomeRows.length} income entries
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton type="button" onClick={handleExport}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Export CSV
              </SecondaryButton>
              <PrimaryButton type="button" onClick={() => setOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Record Income
              </PrimaryButton>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search source, reference, description..."
            />
            <FilterDropdown
              label="Category"
              options={INCOME_CATEGORIES.map((c) => ({ value: c, label: c }))}
              selected={catFilter}
              onChange={setCatFilter}
            />
          </div>

          <DataTable
            data={incomeRows}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No income records match your filters"
            emptyDescription="Clear filters or record a new demonstration income entry."
          />

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Record Income (Demo)</DialogTitle>
                <DialogDescription>
                  Adds a fictional income entry to the shared local demo ledger.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="inc-cat" label="Category" required>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger id="inc-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INCOME_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="inc-prog" label="Program">
                    <Select value={programId} onValueChange={setProgramId}>
                      <SelectTrigger id="inc-prog">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="general">Foundation General</SelectItem>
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
                  <FormField id="inc-date" label="Date" required>
                    <Input
                      id="inc-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="inc-amt" label="Amount (RWF)" required>
                    <Input
                      id="inc-amt"
                      type="number"
                      min={1}
                      value={amountRwf}
                      onChange={(e) => setAmountRwf(e.target.value)}
                      required
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="inc-src" label="Source / Donor" required>
                    <Input
                      id="inc-src"
                      value={payeeOrSource}
                      onChange={(e) => setPayeeOrSource(e.target.value)}
                      placeholder="e.g. Community Partner"
                      required
                    />
                  </FormField>
                  <FormField id="inc-ref" label="Reference Code">
                    <Input
                      id="inc-ref"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="Optional receipt/transfer ref"
                    />
                  </FormField>
                </div>

                <FormField id="inc-desc" label="Description">
                  <Textarea
                    id="inc-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Notes about this inflow..."
                  />
                </FormField>

                <FormField id="inc-file" label="Simulated Receipt Attachment">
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
                    {saving ? "Recording..." : "Save Income"}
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
