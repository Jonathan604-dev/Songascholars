"use client";

import * as React from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DemoBadge } from "@/components/shared/DemoMarkers";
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
import { Progress } from "@/components/ui/progress";
import {
  computeBudgetSummaries,
  type BudgetSummaryRow,
} from "@/features/finance/finance-selectors";
import { financeService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatRwf } from "@/lib/utils/formatters";

export default function FinanceBudgetsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { budgets, programs, transactions } = state.db;

  const rows = React.useMemo(
    () => computeBudgetSummaries(budgets, programs, transactions),
    [budgets, programs, transactions]
  );

  const [editing, setEditing] = React.useState<BudgetSummaryRow | null>(null);
  const [allocatedInput, setAllocatedInput] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openEdit = (row: BudgetSummaryRow) => {
    setEditing(row);
    setAllocatedInput(String(row.budget.allocatedRwf));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editing) return;
    const nextAmount = Number(allocatedInput);
    if (!Number.isFinite(nextAmount) || nextAmount < 0) {
      toast.error("Please enter a valid non-negative RWF allocation.");
      return;
    }
    setSaving(true);
    try {
      await financeService.updateBudgetAllocation(
        editing.budget.id,
        nextAmount,
        user.id
      );
      toast.success(`Updated budget allocation for ${editing.programName}.`);
      setEditing(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update allocation."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="finance">
      <DashboardShell role="finance" pageTitle="Program Budgets">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] bg-white p-4">
            <p className="text-sm text-[#64748B]">
              Track allocated program funds against recorded demo expenses.
              Warning triggers at 80% utilization and danger alert at 100%.
            </p>
            <DemoBadge label="Fictional demonstration data" />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {rows.map((row) => (
              <Card
                key={row.budget.id}
                className="border-t-4 border-t-[#14265B]"
              >
                <CardHeader className="flex flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle>{row.programName}</CardTitle>
                    <p className="text-xs text-[#64748B]">
                      Fiscal Year {row.budget.year}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        row.status === "danger"
                          ? "danger"
                          : row.status === "warning"
                            ? "warning"
                            : "success"
                      }
                    >
                      {row.utilizationPct}% utilized
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(row)}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm tabular-nums">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="rounded-[8px] bg-[#F5F6FA] p-3">
                      <p className="text-[#64748B]">Allocated</p>
                      <p className="mt-1 font-bold text-[#14265B]">
                        {formatRwf(row.budget.allocatedRwf)}
                      </p>
                    </div>
                    <div className="rounded-[8px] bg-[#F5F6FA] p-3">
                      <p className="text-[#64748B]">Recorded Spent</p>
                      <p className="mt-1 font-bold text-[#D9702A]">
                        {formatRwf(row.spentRwf)}
                      </p>
                    </div>
                    <div className="rounded-[8px] bg-[#F5F6FA] p-3">
                      <p className="text-[#64748B]">Remaining</p>
                      <p
                        className={cn(
                          "mt-1 font-bold",
                          row.remainingRwf < 0
                            ? "text-[#B91C1C]"
                            : "text-[#15803D]"
                        )}
                      >
                        {formatRwf(row.remainingRwf)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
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
                    {row.status === "danger" && (
                      <p className="text-xs font-semibold text-[#B91C1C]">
                        Budget limit reached or exceeded (≥100%).
                      </p>
                    )}
                    {row.status === "warning" && (
                      <p className="text-xs font-semibold text-[#B45309]">
                        Approaching budget limit (≥80%).
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Dialog
            open={Boolean(editing)}
            onOpenChange={(next) => !next && setEditing(null)}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Edit Budget Allocation</DialogTitle>
                <DialogDescription>
                  Update FY {editing?.budget.year} demo allocation for{" "}
                  {editing?.programName}. Changes are also reflected in the
                  Manager read-only view.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <FormField
                  id="bud-alloc"
                  label="Allocated Amount (RWF)"
                  required
                >
                  <Input
                    id="bud-alloc"
                    type="number"
                    min={0}
                    value={allocatedInput}
                    onChange={(e) => setAllocatedInput(e.target.value)}
                    required
                  />
                </FormField>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Update Allocation"}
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
