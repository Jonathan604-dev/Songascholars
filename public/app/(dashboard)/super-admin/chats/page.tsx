"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChatView } from "@/features/messages/ChatView";

export default function SuperAdminChatsPage() {
  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Messages">
        <React.Suspense>
          <ChatView />
        </React.Suspense>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
