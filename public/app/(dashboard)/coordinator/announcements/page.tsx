"use client";

import * as React from "react";
import { Megaphone } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { AnnouncementsList } from "@/components/dashboard/DashboardWidgets";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function CoordinatorAnnouncementsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [programId, setProgramId] = React.useState(scope.programs[0]?.id ?? "");
  const [cohortId, setCohortId] = React.useState("all");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!programId && scope.programs[0]?.id) {
      setProgramId(scope.programs[0].id);
    }
  }, [programId, scope.programs]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !body.trim()) {
      toast.error("Title and message body are required.");
      return;
    }
    setSaving(true);
    try {
      await liveCoordinatorApi.createAnnouncement({
        ...(programId ? { programId } : {}),
        ...(cohortId !== "all" ? { cohortId } : {}),
        title: title.trim(),
        body: body.trim(),
        audience: cohortId === "all" ? "all_participants" : "cohort",
      });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");

      const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(user.id, true);
      if (ws && Array.isArray(ws.announcements)) {
        useDemoStore.getState().updateDb((prev) => ({
          ...prev,
          announcements: ws.announcements as typeof prev.announcements,
        }));
      }

      setTitle("");
      setBody("");
      toast.success("Announcement published to database.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not publish announcement.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Announcements">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Megaphone className="h-5 w-5 text-[#EF863E]" />
                <span>Publish Announcement</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePublish} className="space-y-4">
                <FormField id="an-prog" label="Program">
                  <Select value={programId} onValueChange={setProgramId}>
                    <SelectTrigger id="an-prog">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {scope.programs.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="an-coh" label="Audience / Cohort">
                  <Select value={cohortId} onValueChange={setCohortId}>
                    <SelectTrigger id="an-coh">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        All participants in assigned programs
                      </SelectItem>
                      {scope.cohorts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="an-title" label="Title" required>
                  <Input
                    id="an-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </FormField>

                <FormField id="an-body" label="Message" required>
                  <Textarea
                    id="an-body"
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </FormField>

                <PrimaryButton type="submit" loading={saving}>
                  Publish Announcement
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <AnnouncementsList
            title={`Published Announcements (${scope.announcements.length})`}
            announcements={scope.announcements}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
