"use client";

import * as React from "react";
import { ResponsiveContainer } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { cn } from "@/lib/utils/cn";

export interface ChartCardProps {
  title: string;
  description?: string;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyMessage?: string;
  isDemo?: boolean;
  height?: number;
  actions?: React.ReactNode;
  children: React.ReactElement;
  className?: string;
}

export function ChartCard({
  title,
  description,
  isLoading,
  isEmpty,
  emptyMessage = "No data available for this chart yet.",
  isDemo = true,
  height = 260,
  actions,
  children,
  className,
}: ChartCardProps) {
  return (
    <Card className={cn(className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CardTitle>{title}</CardTitle>
            {isDemo && <DemoBadge />}
          </div>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingState variant="detail" />
        ) : isEmpty ? (
          <EmptyState title="No chart data" description={emptyMessage} />
        ) : (
          <div style={{ width: "100%", height }}>
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
