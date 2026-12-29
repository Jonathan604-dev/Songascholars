"use client";

import * as React from "react";
import { FileText, FolderOpen, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FileUpload } from "@/components/forms/FileUpload";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getPrivateDocumentDownloadUrl } from "@/lib/api/media-upload";
import { siteConfig } from "@/lib/config/site.config";
import { financeService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatBytes, formatDate } from "@/lib/utils/formatters";
import type { UploadedDocument } from "@/types";

interface FinanceDocumentRow {
  id: string;
  transactionId: string;
  transactionRef: string;
  name: string;
  category: UploadedDocument["category"];
  sizeBytes: number;
  uploadedAt: string;
}

export default function FinanceDocumentsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { transactions } = state.db;

  const [query, setQuery] = React.useState("");
  const [catFilter, setCatFilter] = React.useState<string[]>([]);
  const [uploadOpen, setUploadOpen] = React.useState(false);

  const [pickedTxnId, setTargetTxnId] = React.useState("");
  // Transactions can arrive after the page opens, so the first one is not kept in state.
  const targetTxnId = pickedTxnId || (transactions[0]?.id ?? "");
  const [docCategory, setDocCategory] =
    React.useState<UploadedDocument["category"]>("Receipt");
  const [stagedDocs, setStagedDocs] = React.useState<UploadedDocument[]>([]);
  const [saving, setSaving] = React.useState(false);

  const allDocs = React.useMemo<FinanceDocumentRow[]>(() => {
    const rows: FinanceDocumentRow[] = [];
    for (const txn of transactions) {
      for (const att of txn.attachments) {
        rows.push({
          id: att.id,
          transactionId: txn.id,
          transactionRef: txn.reference ?? txn.id,
          name: att.name,
          category: att.category,
          sizeBytes: att.sizeBytes,
          uploadedAt: att.uploadedAt,
        });
      }
    }
    return rows.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }, [transactions]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDocs
      .filter((d) =>
        catFilter.length > 0 ? catFilter.includes(d.category) : true
      )
      .filter((d) => {
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.transactionRef.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q)
        );
      });
  }, [allDocs, catFilter, query]);

  const handleSaveUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !targetTxnId || stagedDocs.length === 0) {
      toast.error(
        "Select a target transaction and attach at least one file."
      );
      return;
    }
    setSaving(true);
    try {
      for (const doc of stagedDocs) {
        await financeService.attachDocumentToTransaction(
          targetTxnId,
          { ...doc, category: docCategory },
          user.id
        );
      }
      toast.success("Document added.");
      setStagedDocs([]);
      setUploadOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpen = async (id: string) => {
    try {
      const { downloadUrl } = await getPrivateDocumentDownloadUrl(id);
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open the document.");
    }
  };

  const columns: ColumnDef<FinanceDocumentRow>[] = [
    {
      accessorKey: "name",
      header: "Document",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <FileText
            className="h-4 w-4 shrink-0 text-[#14265B]"
            aria-hidden="true"
          />
          <span className="font-semibold text-[#14265B]">
            {row.original.name}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "category",
      header: "Category",
      cell: ({ row }) => <Badge variant="info">{row.original.category}</Badge>,
    },
    {
      accessorKey: "transactionRef",
      header: "Linked Record",
    },
    {
      accessorKey: "sizeBytes",
      header: "Size",
      cell: ({ row }) => formatBytes(row.original.sizeBytes),
    },
    {
      accessorKey: "uploadedAt",
      header: "Uploaded",
      cell: ({ row }) => formatDate(row.original.uploadedAt),
    },
    ...(siteConfig.demoMode
      ? []
      : [
          {
            id: "open",
            header: "Action",
            cell: ({ row }) => (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Open ${row.original.name}`}
                onClick={() => void handleOpen(row.original.id)}
              >
                Open
              </Button>
            ),
          } satisfies ColumnDef<FinanceDocumentRow>,
        ]),
  ];

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Financial Documents">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-[#64748B]">
                Receipts and reports
              </span>
            </div>
            <PrimaryButton
              type="button"
              disabled={transactions.length === 0}
              onClick={() => setUploadOpen(true)}
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add document
            </PrimaryButton>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search filename, transaction reference..."
            />
            <FilterDropdown
              label="Category"
              options={[
                { value: "Receipt", label: "Receipt" },
                { value: "Report", label: "Report" },
                { value: "Other", label: "Other" },
              ]}
              selected={catFilter}
              onChange={setCatFilter}
            />
          </div>

          <DataTable enableSearch={false}
            data={filtered}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No financial documents attached yet"
            emptyDescription="Receipts and reports will show here."
          />

          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FolderOpen className="h-5 w-5 text-[#EF863E]" />
                  Add a document
                </DialogTitle>
                <DialogDescription>
                  Choose the transaction it belongs to.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveUpload} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="doc-cat" label="Document Category" required>
                    <Select
                      value={docCategory}
                      onValueChange={(v) =>
                        setDocCategory(v as UploadedDocument["category"])
                      }
                    >
                      <SelectTrigger id="doc-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Receipt">Receipt</SelectItem>
                        <SelectItem value="Report">Report</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField id="doc-txn" label="Linked Transaction" required>
                    <Select value={targetTxnId} onValueChange={setTargetTxnId}>
                      <SelectTrigger id="doc-txn">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {transactions.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.reference ?? t.id} · {t.category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField id="doc-up" label="File">
                  <FileUpload
                    ownerId={user?.id ?? "usr_demo_finance"}
                    category={docCategory}
                    documents={stagedDocs}
                    onChange={setStagedDocs}
                    maxFiles={3}
                  />
                </FormField>

                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setUploadOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Attaching..." : "Save document"}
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
