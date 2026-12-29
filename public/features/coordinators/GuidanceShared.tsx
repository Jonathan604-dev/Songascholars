"use client";

import * as React from "react";
import { useDepartment } from "@/features/departments/useDepartment";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { guidanceApi, type GuidanceSetup } from "@/lib/api/guidance-api";
import { runSoon } from "@/lib/utils/run-soon";

export const LEVEL_LABEL = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
} as const;

export function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function useGuidanceSetup() {
  const [setup, setSetup] = React.useState<GuidanceSetup | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const reload = React.useCallback(async () => {
    try {
      setSetup(await guidanceApi.getSetup());
      setError(null);
    } catch (err) {
      setError(errorText(err, "Could not load this page."));
    }
  }, []);
  React.useEffect(() => runSoon(() => {
    void reload();
  }), [reload]);
  const { id: departmentId } = useDepartment();
  const shown = React.useMemo(
    () =>
      setup && departmentId
        ? { ...setup, programs: setup.programs.filter((p) => p.id === departmentId) }
        : setup,
    [setup, departmentId]
  );
  return { setup: shown, error, reload };
}

/** Error, loading and "not switched on" states shared by the guidance pages. */
export function GuidanceGate({
  ready,
  available,
  error,
  children,
}: {
  ready: boolean;
  available: boolean;
  error: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-[10px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
      {!ready ? (
        !error && (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        )
      ) : available ? (
        children
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[#64748B]">
            This page is not switched on yet. Please ask your technical person to finish the setup.
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** Hidden when there is only one program, which is the normal case for a coordinator. */
export function ProgramSelect({
  programs,
  value,
  onChange,
}: {
  programs: Array<{ id: string; name: string }>;
  value: string;
  onChange: (id: string) => void;
}) {
  if (programs.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-[#475569] dark:text-slate-300">
      Program
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
      >
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
