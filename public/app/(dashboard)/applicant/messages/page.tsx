"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChatView } from "@/features/messages/ChatView";
import { useLanguage } from "@/lib/i18n/useLanguage";

export default function ApplicantMessagesPage() {
  const { t } = useLanguage();
  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Messages")}>
        <React.Suspense>
          <ChatView />
        </React.Suspense>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
