"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatRwf } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";

export default function ManagerBudgetsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Program Budgets (Read-Only)">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#EF863E]/50 bg-[#FDEEE3] p-4 text-xs text-[#14265B]">
            <span>
              <strong>Read-only Finance link:</strong> Figures reflect Finance
              Officer budget allocations and recorded expenses in the shared demo
              store.
            </span>
            <DemoBadge label="Demo Figures" />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {scope.budgets.map((budget) => {
              const prog = scope.programs.find((p) => p.id === budget.programId);
              const spent = state.db.transactions
                .filter(
                  (t) =>
                    t.type === "expense" && t.programId === budget.programId
                )
                .reduce((acc, t) => acc + t.amountRwf, 0);
              const remaining = budget.allocatedRwf - spent;
              const pct =
                budget.allocatedRwf > 0
                  ? Math.round((spent / budget.allocatedRwf) * 100)
                  : 0;
              const isDanger = pct >= 100;
              const isWarning = pct >= 80 && pct < 100;

              return (
                <Card
                  key={budget.id}
                  className="border-t-4 border-t-[#14265B]"
                >
                  <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <div>
                      <CardTitle>{prog?.name ?? "Program"}</CardTitle>
                      <p className="text-xs text-[#64748B]">
                        Fiscal Year {budget.year}
                      </p>
                    </div>
                    <Badge
                      variant={
                        isDanger ? "danger" : isWarning ? "warning" : "success"
                      }
                    >
                      {pct}% utilized
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm tabular-nums">
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div className="rounded-[8px] bg-[#F5F6FA] p-3">
                        <p className="text-[#64748B]">Allocated</p>
                        <p className="mt-1 font-bold text-[#14265B]">
                          {formatRwf(budget.allocatedRwf)}
                        </p>
                      </div>
                      <div className="rounded-[8px] bg-[#F5F6FA] p-3">
                        <p className="text-[#64748B]">Recorded Spent</p>
                        <p className="mt-1 font-bold text-[#D9702A]">
                          {formatRwf(spent)}
                        </p>
                      </div>
                      <div className="rounded-[8px] bg-[#F5F6FA] p-3">
                        <p className="text-[#64748B]">Remaining</p>
                        <p
                          className={cn(
                            "mt-1 font-bold",
                            remaining < 0 ? "text-[#B91C1C]" : "text-[#15803D]"
                          )}
                        >
                          {formatRwf(remaining)}
                        </p>
                      </div>
                    </div>
                    <Progress
                      value={Math.min(100, pct)}
                      indicatorClassName={
                        isDanger
                          ? "bg-[#B91C1C]"
                          : isWarning
                            ? "bg-[#B45309]"
                            : "bg-[#14265B]"
                      }
                    />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
