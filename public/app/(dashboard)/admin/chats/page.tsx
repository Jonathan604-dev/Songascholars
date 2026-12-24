"use client";

import * as React from "react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChatView } from "@/features/messages/ChatView";

export default function AdminChatsPage() {
  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Messages">
        <React.Suspense>
          <ChatView />
        </React.Suspense>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
