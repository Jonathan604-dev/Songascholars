"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ApplicationWizard } from "@/features/applications/ApplicationWizard";
import { useLanguage } from "@/lib/i18n/useLanguage";

function NewApplicationContent() {
  const searchParams = useSearchParams();
  return (
    <ApplicationWizard
      initialOpportunityId={searchParams.get("opportunityId") ?? undefined}
      initialProgramId={searchParams.get("programId") ?? undefined}
      draftId={searchParams.get("draftId") ?? undefined}
    />
  );
}

export default function NewApplicationPage() {
  const { t } = useLanguage();
  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Application Wizard")}>
        <React.Suspense
          fallback={
            <div className="text-sm text-[#64748B]">
              {t("Loading application wizard...")}
            </div>
          }
        >
          <NewApplicationContent />
        </React.Suspense>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
