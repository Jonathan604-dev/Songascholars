"use client";

import * as React from "react";
import { AlertTriangle, Download, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { StatCard } from "@/components/dashboard/StatCard";
import { StatCardRow } from "@/components/dashboard/DashboardWidgets";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { computeScrunchiesSummary } from "@/features/finance/finance-selectors";
import { financeService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate, formatRwf } from "@/lib/utils/formatters";
import type { Product, Sale } from "@/types";

export default function FinanceBusinessPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { products, sales, transactions } = state.db;

  const summary = React.useMemo(
    () => computeScrunchiesSummary(products, sales, transactions),
    [products, sales, transactions]
  );

  const [saleOpen, setSaleOpen] = React.useState(false);
  const [expOpen, setExpOpen] = React.useState(false);
  const [prodOpen, setProdOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(
    null
  );

  // Sale state
  const [saleProductId, setSaleProductId] = React.useState(
    products.find((p) => p.stock > 0)?.id ?? products[0]?.id ?? ""
  );
  const [saleQty, setSaleQty] = React.useState("2");
  const [saleChannel, setSaleChannel] =
    React.useState<Sale["channel"]>("Direct");
  const [saleDate, setSaleDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Expense state
  const [expAmount, setExpAmount] = React.useState("18000");
  const [expVendor, setExpVendor] = React.useState("Kigali Fabric Supplier");
  const [expDesc, setExpDesc] = React.useState(
    "Satin & kitenge fabric restock"
  );

  // Product state
  const [prodName, setProdName] = React.useState("");
  const [prodColour, setProdColour] = React.useState("");
  const [prodPrice, setProdPrice] = React.useState("2500");
  const [prodStock, setProdStock] = React.useState("20");
  const [saving, setSaving] = React.useState(false);

  const openNewProduct = () => {
    setEditingProduct(null);
    setProdName("");
    setProdColour("");
    setProdPrice("2500");
    setProdStock("20");
    setProdOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setProdName(p.name);
    setProdColour(p.colour);
    setProdPrice(String(p.priceRwf));
    setProdStock(String(p.stock));
    setProdOpen(true);
  };

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const prod = products.find((p) => p.id === saleProductId);
    const qty = Number(saleQty);
    if (!prod || !qty || qty <= 0) {
      toast.error("Choose a product and enter a valid quantity.");
      return;
    }
    setSaving(true);
    try {
      await financeService.recordSale(
        {
          productId: prod.id,
          quantity: qty,
          unitPriceRwf: prod.priceRwf,
          date: saleDate,
          channel: saleChannel,
        },
        user.id
      );
      toast.success("Scrunchie sale recorded and stock updated.");
      setSaleOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to record sale."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRecordBusinessExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = Number(expAmount);
    if (!amt || amt <= 0 || !expVendor.trim()) {
      toast.error("Vendor and positive RWF amount are required.");
      return;
    }
    setSaving(true);
    try {
      await financeService.recordBusinessExpense(
        {
          amountRwf: amt,
          date: saleDate,
          category: "Training Materials",
          payeeOrSource: expVendor.trim(),
          description: expDesc.trim() || "Scrunchies material supplies",
        },
        user.id
      );
      toast.success("Business expense recorded in Girls Initiative ledger.");
      setExpOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !prodName.trim() || !prodColour.trim()) {
      toast.error("Product name and colour are required.");
      return;
    }
    setSaving(true);
    try {
      await financeService.saveProduct(
        {
          id: editingProduct?.id,
          name: prodName.trim(),
          colour: prodColour.trim(),
          priceRwf: Math.max(500, Number(prodPrice) || 2500),
          stock: Math.max(0, Number(prodStock) || 0),
          status: Number(prodStock) > 0 ? "available" : "out_of_stock",
          image: editingProduct?.image ?? "/images/placeholder-program.svg",
        },
        user.id
      );
      toast.success(editingProduct ? "Product updated." : "Product added.");
      setProdOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportSales = () => {
    exportToCsv("scrunchies-sales", sales, [
      { header: "Date", accessor: (r) => r.date },
      {
        header: "Product",
        accessor: (r) =>
          products.find((p) => p.id === r.productId)?.name ?? r.productId,
      },
      { header: "Quantity", accessor: (r) => r.quantity },
      { header: "Unit Price (RWF)", accessor: (r) => r.unitPriceRwf },
      { header: "Total (RWF)", accessor: (r) => r.quantity * r.unitPriceRwf },
      { header: "Channel", accessor: (r) => r.channel },
    ]);
    toast.success("Scrunchies sales CSV exported.");
  };

  const productColumns: ColumnDef<Product>[] = [
    {
      accessorKey: "name",
      header: "Product",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">{row.original.name}</p>
          <p className="text-xs text-[#64748B]">{row.original.colour}</p>
        </div>
      ),
    },
    {
      accessorKey: "priceRwf",
      header: "Unit Price",
      cell: ({ row }) => formatRwf(row.original.priceRwf),
    },
    {
      accessorKey: "stock",
      header: "Stock",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="font-bold tabular-nums">{row.original.stock}</span>
          {row.original.stock > 0 && row.original.stock <= 10 && (
            <Badge variant="warning">Low Stock</Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openEditProduct(row.original)}
        >
          Edit Stock / Price
        </Button>
      ),
    },
  ];

  const salesColumns: ColumnDef<Sale>[] = [
    {
      accessorKey: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.date),
    },
    {
      id: "product",
      header: "Product",
      accessorFn: (row) =>
        products.find((p) => p.id === row.productId)?.name ?? row.productId,
    },
    {
      accessorKey: "quantity",
      header: "Qty",
    },
    {
      id: "total",
      header: "Revenue",
      cell: ({ row }) => (
        <span className="font-bold text-[#15803D] tabular-nums">
          {formatRwf(row.original.quantity * row.original.unitPriceRwf)}
        </span>
      ),
    },
    {
      accessorKey: "channel",
      header: "Channel",
      cell: ({ row }) => <Badge variant="neutral">{row.original.channel}</Badge>,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell
        role="finance"
        pageTitle="Business Activities: Girls' Scrunchies Business"
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3]/70 p-4 text-xs text-[#14265B]">
            <span>
              <strong>Side Project Note:</strong> Simple tracking for a side
              project – not a full accounting system.
            </span>
          </div>

          {(summary.lowStockProducts.length > 0 ||
            summary.outOfStockProducts.length > 0) && (
            <div className="flex items-start gap-3 rounded-[10px] border border-[#B45309]/30 bg-[#FEF3C7]/60 p-4 text-xs text-[#78350F]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
                aria-hidden="true"
              />
              <div>
                <p className="font-bold">Inventory Restock Alerts</p>
                <p className="mt-0.5">
                  {summary.outOfStockProducts.length} product(s) out of stock (
                  {summary.outOfStockProducts.map((p) => p.name).join(", ") ||
                    "none"}
                  ) and {summary.lowStockProducts.length} running low (≤10
                  units).
                </p>
              </div>
            </div>
          )}

          <StatCardRow>
            <StatCard
              label="Scrunchies Revenue"
              value={formatRwf(summary.salesRevenue)}
              trend={`${summary.unitsSold} units sold`}
              icon={<ShoppingBag className="h-5 w-5 text-[#14265B]" />}
            />
            <StatCard
              label="Business Expenses"
              value={formatRwf(summary.businessExpenses)}
              trend={`${summary.businessExpensesList.length} supply entries`}
            />
            <StatCard
              label="Estimated Net Margin"
              value={formatRwf(summary.netMarginRwf)}
              trend="Revenue minus tracked costs"
            />
            <StatCard
              label="Catalog Items"
              value={products.length}
              trend={`${summary.outOfStockProducts.length} out of stock`}
            />
          </StatCardRow>

          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="button" onClick={() => setSaleOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Record Sale
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setExpOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Record Business Expense
            </SecondaryButton>
            <SecondaryButton type="button" onClick={openNewProduct}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add Product
            </SecondaryButton>
            <SecondaryButton type="button" onClick={handleExportSales}>
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Export Sales CSV
            </SecondaryButton>
          </div>

          <Tabs defaultValue="inventory" className="space-y-4">
            <TabsList>
              <TabsTrigger value="inventory">
                Inventory ({products.length})
              </TabsTrigger>
              <TabsTrigger value="sales">
                Sales History ({sales.length})
              </TabsTrigger>
              <TabsTrigger value="expenses">
                Business Expenses ({summary.businessExpensesList.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="inventory">
              <DataTable
                data={products}
                columns={productColumns}
                compact={state.compactTables}
                emptyTitle="No products in catalog"
                emptyDescription="Add scrunchies products to track inventory."
              />
            </TabsContent>

            <TabsContent value="sales">
              <DataTable
                data={[...sales].sort((a, b) => b.date.localeCompare(a.date))}
                columns={salesColumns}
                compact={state.compactTables}
                emptyTitle="No sales recorded yet"
                emptyDescription="Record a scrunchie sale to log revenue and deduct stock."
              />
            </TabsContent>

            <TabsContent value="expenses">
              <Card>
                <CardHeader>
                  <CardTitle>Tracked Business Supply Expenses</CardTitle>
                </CardHeader>
                <CardContent className="divide-y divide-[#E5E7EB]">
                  {summary.businessExpensesList.length === 0 ? (
                    <p className="py-6 text-sm text-[#64748B]">
                      No standalone business supply expenses logged yet. Use
                      &ldquo;Record Business Expense&rdquo; above to add fabric,
                      elastic, or packaging costs.
                    </p>
                  ) : (
                    summary.businessExpensesList.map((e) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#14265B]">
                            {e.payeeOrSource}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {formatDate(e.date)} · {e.description}
                          </p>
                        </div>
                        <span className="font-bold text-[#B91C1C] tabular-nums">
                          -{formatRwf(e.amountRwf)}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <Dialog open={saleOpen} onOpenChange={setSaleOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Record Scrunchie Sale</DialogTitle>
                <DialogDescription>
                  Automatically updates stock and logs a Scrunchies Sales
                  income transaction.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleRecordSale} className="space-y-4">
                <FormField id="sal-prd" label="Product" required>
                  <Select
                    value={saleProductId}
                    onValueChange={setSaleProductId}
                  >
                    <SelectTrigger id="sal-prd">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem
                          key={p.id}
                          value={p.id}
                          disabled={p.stock === 0}
                        >
                          {p.name} ({p.stock} left · {formatRwf(p.priceRwf)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sal-qty" label="Quantity" required>
                    <Input
                      id="sal-qty"
                      type="number"
                      min={1}
                      value={saleQty}
                      onChange={(e) => setSaleQty(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="sal-ch" label="Channel">
                    <Select
                      value={saleChannel}
                      onValueChange={(v) => setSaleChannel(v as Sale["channel"])}
                    >
                      <SelectTrigger id="sal-ch">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Direct">Direct</SelectItem>
                        <SelectItem value="Event">Event</SelectItem>
                        <SelectItem value="Online enquiry">
                          Online enquiry
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
                <FormField id="sal-date" label="Date" required>
                  <Input
                    id="sal-date"
                    type="date"
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    required
                  />
                </FormField>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setSaleOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Recording..." : "Confirm Sale"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={expOpen} onOpenChange={setExpOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Record Scrunchies Business Expense</DialogTitle>
                <DialogDescription>
                  Track raw materials, packaging, or craft tool costs.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleRecordBusinessExpense} className="space-y-4">
                <FormField id="bexp-vendor" label="Supplier / Vendor" required>
                  <Input
                    id="bexp-vendor"
                    value={expVendor}
                    onChange={(e) => setExpVendor(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="bexp-amt" label="Amount (RWF)" required>
                  <Input
                    id="bexp-amt"
                    type="number"
                    min={1}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="bexp-desc" label="Description">
                  <Textarea
                    id="bexp-desc"
                    rows={3}
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                  />
                </FormField>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setExpOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Expense"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={prodOpen} onOpenChange={setProdOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {editingProduct ? "Edit Product" : "Add Scrunchies Product"}
                </DialogTitle>
                <DialogDescription>
                  Updates the Songa Scrunchies catalog shared with the public
                  shop page.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveProduct} className="space-y-4">
                <FormField id="prd-name" label="Product Name" required>
                  <Input
                    id="prd-name"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="prd-col" label="Colour / Finish" required>
                  <Input
                    id="prd-col"
                    value={prodColour}
                    onChange={(e) => setProdColour(e.target.value)}
                    required
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prd-price" label="Price (RWF)" required>
                    <Input
                      id="prd-price"
                      type="number"
                      min={500}
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="prd-stock" label="Stock Count" required>
                    <Input
                      id="prd-stock"
                      type="number"
                      min={0}
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setProdOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Product"}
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
