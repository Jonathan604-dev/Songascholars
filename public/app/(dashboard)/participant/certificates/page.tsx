"use client";

import * as React from "react";
import { Award, Eye, Printer } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Logo } from "@/components/shared/Logo";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Certificate } from "@/types";

export default function ParticipantCertificatesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [previewCert, setPreviewCert] = React.useState<Certificate | null>(null);

  const previewCohort = state.db.cohorts.find(
    (c) => c.id === previewCert?.cohortId
  );

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Certificates">
        <div className="space-y-6">
          <div className="rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-4 text-xs font-medium text-[#14265B]">
            <strong>Demo honesty notice:</strong> Certificates shown below are
            simulated demonstration previews and carry a &ldquo;DEMONSTRATION –
            NOT A VALID CERTIFICATE&rdquo; watermark.
          </div>

          {scope.certificates.length === 0 ? (
            <EmptyState
              title="No certificates issued yet"
              description="Approved or issued demonstration certificates for your cohorts will appear here."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {scope.certificates.map((cert) => {
                const cohort = state.db.cohorts.find(
                  (c) => c.id === cert.cohortId
                );
                return (
                  <Card key={cert.id} className="border-t-4 border-t-[#14265B]">
                    <CardHeader className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="orange">Demo Certificate</Badge>
                        <StatusBadge status={cert.status} />
                      </div>
                      <CardTitle className="flex items-start gap-2 text-lg">
                        <Award className="mt-0.5 h-5 w-5 shrink-0 text-[#EF863E]" />
                        <span>{cert.title}</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1 text-xs text-[#64748B]">
                      <p>Cohort: {cohort?.name ?? "Songa Cohort"}</p>
                      <p>
                        Date:{" "}
                        {cert.issuedAt ? formatDate(cert.issuedAt) : "Pending approval"}
                      </p>
                    </CardContent>
                    <CardFooter>
                      <SecondaryButton
                        size="sm"
                        className="w-full"
                        onClick={() => setPreviewCert(cert)}
                      >
                        <Eye className="h-4 w-4" />
                        <span>Preview &amp; Print</span>
                      </SecondaryButton>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Dialog
          open={Boolean(previewCert)}
          onOpenChange={(open) => !open && setPreviewCert(null)}
        >
          <DialogContent className="max-w-2xl">
            <DialogHeader className="no-print">
              <DialogTitle>Certificate Preview (Demonstration)</DialogTitle>
              <DialogDescription>
                Use Print / Save PDF to test browser print styling.
              </DialogDescription>
            </DialogHeader>

            <div className="relative overflow-hidden rounded-[12px] border-4 border-[#14265B] bg-white p-8 text-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center -rotate-12 opacity-15"
              >
                <span className="font-serif text-2xl font-black tracking-widest text-[#B91C1C] uppercase sm:text-3xl">
                  DEMONSTRATION – NOT A VALID CERTIFICATE
                </span>
              </div>

              <div className="relative z-10 space-y-5">
                <div className="flex justify-center">
                  <Logo variant="full" tone="dark" />
                </div>
                <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
                  DEMONSTRATION – NOT A VALID CERTIFICATE
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                  {previewCert?.title}
                </h2>
                <p className="text-sm text-[#64748B]">Awarded in demo mode to</p>
                <p className="font-serif text-3xl font-bold text-[#14265B]">
                  {user ? `${user.firstName} ${user.lastName}` : "Demo Scholar"}
                </p>
                <p className="text-sm text-[#1E293B]">
                  For participation in{" "}
                  <strong>{previewCohort?.name ?? "Songa Cohort"}</strong>
                </p>
                <div className="mx-auto h-[3px] w-16 rounded-full bg-[#EF863E]" />
                <p className="text-xs text-[#64748B]">
                  Kigali, Rwanda ·{" "}
                  {previewCert?.issuedAt
                    ? formatDate(previewCert.issuedAt)
                    : "Pending"}
                </p>
              </div>
            </div>

            <div className="no-print flex justify-end gap-2 pt-2">
              <PrimaryButton size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                <span>Print / Save PDF</span>
              </PrimaryButton>
            </div>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
