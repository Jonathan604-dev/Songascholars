import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { cn } from "@/lib/utils/cn";

export interface StatCardProps {
  label: string;
  value: string | number;
  trend?: string;
  trendTone?: "positive" | "negative" | "neutral";
  icon?: React.ReactNode;
  isDemo?: boolean;
  demoLabel?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  trend,
  trendTone = "neutral",
  icon,
  isDemo = true,
  demoLabel = "Demo",
  className,
}: StatCardProps) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold tracking-wide text-[#64748B] uppercase">
                {label}
              </p>
              {isDemo && <DemoBadge label={demoLabel} />}
            </div>
            <p className="font-serif text-2xl font-bold text-[#14265B] tabular-nums">
              {value}
            </p>
          </div>
          {icon && (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#E6EAF4] text-[#14265B]">
              {icon}
            </div>
          )}
        </div>
        {trend && (
          <p
            className={cn(
              "mt-3 text-xs font-bold",
              trendTone === "positive"
                ? "text-[#15803D]"
                : trendTone === "negative"
                  ? "text-[#B91C1C]"
                  : "text-[#64748B]"
            )}
          >
            {trend}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
