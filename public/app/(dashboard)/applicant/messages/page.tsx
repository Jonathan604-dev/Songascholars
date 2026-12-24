"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChatView } from "@/features/messages/ChatView";

export default function ApplicantMessagesPage() {
  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Messages">
        <React.Suspense>
          <ChatView />
        </React.Suspense>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
