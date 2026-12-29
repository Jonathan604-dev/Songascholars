"use client";

import * as React from "react";
import { Globe, Layers, Megaphone, Send, Shield } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { FormField } from "@/components/forms/FormField";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { CountCard } from "@/components/shared/CountCard";
import { SearchInput } from "@/components/shared/SearchInput";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/features/student/useDraft";
import { liveStaffApi } from "@/lib/api/staff-api";
import { useLive } from "@/lib/realtime/useLive";
import { useDepartment, useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime, formatPersonName } from "@/lib/utils/formatters";
import type { RoleKey } from "@/types";

const EVERYONE = "everyone";
const STAFF = "staff";
interface Draft {
  to: string;
  title: string;
  body: string;
}
const EMPTY: Draft = { to: EVERYONE, title: "", body: "" };

/** Administrators write to every learner, to one program, or to the teachers. */
function AnnouncementsContent() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { id: departmentId } = useDepartment();
  const { programs, cohorts } = useDepartmentDb();
  const draft = useDraft<Draft>("announcement");
  const [form, setForm] = React.useState<Draft>(() => {
    const saved = draft.read() ?? EMPTY;
    // Starts on the chosen department, so a message is not sent to everyone by mistake.
    return departmentId && saved.to !== STAFF ? { ...saved, to: departmentId } : saved;
  });
  const [problems, setProblems] = React.useState<{ title?: string; body?: string }>({});
  const [confirming, setConfirming] = React.useState(false);
  const [search, setSearch] = React.useState("");

  const { data, error, reload } = useLive(
    user?.id,
    async () => (await liveStaffApi.listAnnouncements(user?.id ?? "")).items ?? [],
    ["learning"]
  );

  const receiver = (to: string) =>
    to === EVERYONE
      ? "all students"
      : to === STAFF
        ? "all teachers"
        : `students of ${programs.find((p) => p.id === to)?.name ?? "this program"}`;

  const change = (patch: Partial<Draft>) => {
    const next = { ...form, ...patch };
    setForm(next);
    setProblems({});
    draft.write(next);
  };

  const review = (e: React.FormEvent) => {
    e.preventDefault();
    const found: typeof problems = {};
    if (form.title.trim().length < 3) found.title = "Write a title of 3 letters or more.";
    if (form.body.trim().length < 5) found.body = "Write the message.";
    setProblems(found);
    if (!found.title && !found.body) setConfirming(true);
  };

  const send = async () => {
    try {
      await liveStaffApi.createAnnouncement({
        title: form.title.trim(),
        body: form.body.trim(),
        audience: form.to === STAFF ? "staff" : "all_participants",
        ...(form.to !== EVERYONE && form.to !== STAFF ? { programId: form.to } : {}),
      });
      setForm({ ...EMPTY, to: form.to });
      draft.write(null);
      setConfirming(false);
      toast.success(`Sent to ${receiver(form.to)}.`);
      await reload(true);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not send. Please try again."
      );
    }
  };

  const inDepartment = (data ?? []).filter(
    (row) =>
      !departmentId ||
      (!row.program_id && !row.cohort_id) ||
      row.program_id === departmentId ||
      cohorts.some((c) => c.id === row.cohort_id)
  );
  const items = inDepartment.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    body: String(row.body),
    author: formatPersonName(String(row.author_name ?? "")) || "Songa team",
    publishedAt: String(row.published_at),
    staff: row.audience === "staff",
    to: row.cohort_name
      ? String(row.cohort_name)
      : row.program_name
        ? String(row.program_name)
        : row.audience === "staff"
          ? "All teachers"
          : "All students",
    wide: !row.program_id && !row.cohort_id,
  }));
  const q = search.trim().toLowerCase();
  const shown = items.filter(
    (a) => !q || `${a.title} ${a.body} ${a.to} ${a.author}`.toLowerCase().includes(q)
  );

  if (!data) {
    return error ? (
      <ErrorState
        title="Could not load the announcements"
        message={error}
        onRetry={() => void reload(true)}
      />
    ) : (
      <div className="space-y-6" aria-busy="true">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-[12px]" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-[12px]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CountCard label="All announcements" value={items.length} icon={Megaphone} />
        <CountCard
          label="To all students"
          value={items.filter((a) => a.wide && !a.staff).length}
          tone="green"
          icon={Globe}
        />
        <CountCard
          label="To a program or class"
          value={items.filter((a) => !a.wide && !a.staff).length}
          tone="orange"
          icon={Layers}
        />
        <CountCard
          label="To teachers"
          value={items.filter((a) => a.staff).length}
          tone="blue"
          icon={Shield}
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg text-[#14265B]">New announcement</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={review} className="space-y-4" noValidate>
              <FormField id="an-to" label="Who gets it?" required>
                <Select value={form.to} onValueChange={(to) => change({ to })}>
                  <SelectTrigger id="an-to">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={EVERYONE}>All students</SelectItem>
                    {programs.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        Students of {p.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={STAFF}>Teachers only</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="an-title" label="Title" required error={problems.title}>
                <Input
                  id="an-title"
                  maxLength={240}
                  value={form.title}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </FormField>
              <FormField id="an-body" label="Message" required error={problems.body}>
                <Textarea
                  id="an-body"
                  rows={6}
                  maxLength={5000}
                  value={form.body}
                  onChange={(e) => change({ body: e.target.value })}
                />
              </FormField>
              <PrimaryButton type="submit" className="w-full">
                <Send className="h-4 w-4" />
                <span>Send</span>
              </PrimaryButton>
            </form>
          </CardContent>
        </Card>

        <section className="space-y-3 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">Sent</h2>
            <SearchInput value={search} onChange={setSearch} placeholder="Search announcements..." />
          </div>
          {shown.length === 0 ? (
            <EmptyState
              title={q ? "Nothing matches your search" : "No announcements yet"}
              description={q ? "Try another word." : "What you send shows here."}
            />
          ) : (
            <ul className="space-y-3">
              {shown.map((a) => (
                <li key={a.id}>
                  <Card>
                    <CardContent className="space-y-2 pt-5">
                      <p className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <Badge variant={a.staff ? "info" : "orange"}>{a.to}</Badge>
                        {a.author} · {formatDateTime(a.publishedAt)}
                      </p>
                      <h3 className="font-bold text-[#14265B]">{a.title}</h3>
                      <p className="whitespace-pre-line break-words text-sm text-[#475569]">
                        {a.body}
                      </p>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmationDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Send this announcement?"
        description={`"${form.title.trim()}" goes to ${receiver(form.to)} now. It cannot be taken back.`}
        confirmLabel="Send"
        onConfirm={send}
      />
    </div>
  );
}

export function AnnouncementsOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
}) {
  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Announcements">
        <AnnouncementsContent />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
