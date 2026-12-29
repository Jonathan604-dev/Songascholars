"use client";

import * as React from "react";
import { useDepartment, useDepartmentDb } from "@/features/departments/useDepartment";
import Link from "next/link";
import { AlertCircle, Bell, CheckCircle2, Clock, Users } from "lucide-react";
import { toast } from "sonner";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { studentProgressApi, type FallingBehind } from "@/lib/api/student-progress-api";
import { useStaffPortal } from "@/features/coordinators/staff-portal";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";

const DAY_MS = 86_400_000;

export function RiskBadge({ level }: { level: "high" | "medium" }) {
  return (
    <Badge variant={level === "high" ? "danger" : "warning"}>
      {level === "high" ? "Needs help now" : "Keep an eye on"}
    </Badge>
  );
}

export function FallingBehindView() {
  const { base: portalBase } = useStaffPortal();
  const [loaded, setData] = React.useState<FallingBehind | null>(null);
  const { id: departmentId } = useDepartment();
  const { enrollments } = useDepartmentDb();
  const data = React.useMemo(() => {
    if (!loaded || !departmentId) return loaded;
    const active = enrollments.filter((e) => e.status === "active");
    return {
      activeStudents: new Set(active.map((e) => e.participantId)).size,
      items: loaded.items.filter((i) => i.programId === departmentId),
    };
  }, [loaded, departmentId, enrollments]);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [now] = React.useState(() => Date.now());

  const load = React.useCallback(async () => {
    try {
      setData(await studentProgressApi.listFallingBehind());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load students.");
    }
  }, []);

  React.useEffect(() => {
    const cancelFirst = runSoon(() => void load());
    const stop = subscribeCacheInvalidation((event) => {
      if (event.entity === "learning") void load();
    });
    return () => {
      cancelFirst();
      stop();
    };
  }, [load]);

  const remind = async (id: string, name: string) => {
    setBusyId(id);
    try {
      await studentProgressApi.sendReminder(id);
      toast.success(`Reminder sent to ${name}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send the reminder.");
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items ?? [];
  const q = search.trim().toLowerCase();
  const shown = items.filter(
    (i) => !q || i.studentName.toLowerCase().includes(q) || i.courseTitle.toLowerCase().includes(q)
  );
  const count = (level: "high" | "medium") =>
    new Set(items.filter((i) => i.riskLevel === level).map((i) => i.participantId)).size;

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

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Active students", value: data?.activeStudents ?? 0, icon: Users },
          { label: "Need help now", value: count("high"), icon: AlertCircle },
          { label: "Keep an eye on", value: count("medium"), icon: Clock },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-center justify-between gap-2 p-4">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">{stat.label}</p>
                {data ? (
                  <p className="mt-1 font-serif text-2xl font-bold text-[#14265B] dark:text-slate-100">
                    {stat.value}
                  </p>
                ) : (
                  <Skeleton className="mt-1 h-8 w-12" />
                )}
              </div>
              <stat.icon className="h-5 w-5 text-[#EF863E]" />
            </CardContent>
          </Card>
        ))}
      </div>

      {!data ? (
        !error && (
          <div className="space-y-3" aria-busy="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        )
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-[#047857]" />
            <p className="font-semibold text-[#14265B] dark:text-slate-100">
              {data.activeStudents === 0 ? "No active students yet" : "Nobody is falling behind"}
            </p>
            <p className="max-w-md text-sm text-[#64748B]">
              Students appear here after 7 days without activity, or when they are behind
              schedule, have overdue assignments, or miss sessions.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student or course"
            aria-label="Search by student or course"
            className="max-w-sm"
          />
          {shown.length === 0 && (
            <p className="text-sm text-[#64748B]">No student or course matches your search.</p>
          )}
          <ul className="space-y-3">
            {shown.map((item) => {
              const remindedRecently =
                item.lastReminderAt !== null &&
                now - new Date(item.lastReminderAt).getTime() < DAY_MS;
              return (
                <li key={item.enrollmentId}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`${portalBase}/participants/${item.participantId}`}
                            className="font-serif text-base font-bold text-[#14265B] underline-offset-2 hover:underline dark:text-slate-100"
                          >
                            {item.studentName}
                          </Link>
                          {item.riskLevel && <RiskBadge level={item.riskLevel} />}
                        </div>
                        <p className="text-xs text-[#64748B]">
                          {item.courseTitle}, {item.progressPercent}% complete
                        </p>
                        <ul className="space-y-0.5 text-sm text-[#1E293B] dark:text-slate-200">
                          {item.reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                        {item.lastReminderAt && (
                          <p className="text-xs text-[#64748B]">
                            Last reminder: {formatDate(item.lastReminderAt)}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          disabled={busyId !== null || remindedRecently}
                          onClick={() => void remind(item.participantId, item.studentName)}
                        >
                          <Bell className="h-4 w-4" />
                          <span>{remindedRecently ? "Reminder sent" : "Send reminder"}</span>
                        </SecondaryButton>
                        <SecondaryButton size="sm" asChild>
                          <Link href={`${portalBase}/participants/${item.participantId}`}>
                            Open profile
                          </Link>
                        </SecondaryButton>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
