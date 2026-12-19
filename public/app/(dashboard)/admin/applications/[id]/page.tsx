"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils/formatters";

export default function AdminApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const application = state.db.applications.find((a) => a.id === params.id);
  const program = state.db.programs.find(
    (p) => p.id === application?.programId
  );

  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  if (!application) {
    return (
      <DashboardRouteGuard allowedRole="admin">
        <DashboardShell role="admin" pageTitle="Application Details">
          <EmptyState
            title="Application not found"
            description="Return to the Admin applications directory."
            action={
              <SecondaryButton asChild>
                <Link href="/admin/applications">Back to Applications</Link>
              </SecondaryButton>
            }
          />
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  const handleDecision = async (
    status: "accepted" | "waitlisted" | "rejected"
  ) => {
    if (!actor) return;
    setSaving(true);
    try {
      await operationsService.bulkDecideApplications({
        applicationIds: [application.id],
        status,
        note: note.trim() || undefined,
        actorId: actor.id,
      });
      toast.success(`Application ${application.reference} marked as ${status}.`);
      setNote("");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell
        role="admin"
        pageTitle={`Application ${application.reference}`}
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SecondaryButton asChild size="sm">
              <Link href="/admin/applications">← All Applications</Link>
            </SecondaryButton>
            <StatusBadge status={application.status} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                {application.personal.firstName} {application.personal.lastName}{" "}
                — {program?.name ?? "Songa Program"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#1E293B]">
              <div className="grid gap-3 sm:grid-cols-2">
                <p>
                  <strong>Email:</strong> {application.personal.email}
                </p>
                <p>
                  <strong>Phone:</strong> {application.personal.phone}
                </p>
                <p>
                  <strong>Location:</strong> {application.personal.city},{" "}
                  {application.personal.country}
                </p>
                <p>
                  <strong>Submitted:</strong>{" "}
                  {application.submittedAt
                    ? formatDateTime(application.submittedAt)
                    : "Draft"}
                </p>
              </div>

              <div>
                <p className="font-bold text-[#14265B]">Motivation Statement</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#475569]">
                  {application.motivation.whyOpportunity}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Administrative Decision</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional decision note visible in status history..."
              />
              <div className="flex flex-wrap gap-2">
                <PrimaryButton
                  type="button"
                  disabled={saving}
                  onClick={() => handleDecision("accepted")}
                >
                  Accept Application
                </PrimaryButton>
                <SecondaryButton
                  type="button"
                  disabled={saving}
                  onClick={() => handleDecision("waitlisted")}
                >
                  Waitlist
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  disabled={saving}
                  onClick={() => handleDecision("rejected")}
                >
                  Decline
                </SecondaryButton>
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
