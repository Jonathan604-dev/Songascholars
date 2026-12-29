"use client";

import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDemoStore } from "@/lib/store/demo-store";

export default function AdminSettingsPage() {
  const settings = useDemoStore((s) => s.db.platformSettings);
  const rows = [
    ["Email of Songa", settings.organizationContactEmail || "Not written yet"],
    ["Rows shown in a list", String(settings.defaultPageSize)],
    [
      "Coordinators can accept students",
      settings.coordinatorsCanApproveApplications ? "Yes" : "No, only managers",
    ],
    ["Days a person stays signed in with “Remember me”", String(settings.sessionLengthDays)],
    ["Wrong passwords before an account locks", String(settings.lockoutAttempts)],
  ];

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Settings">
        <div className="max-w-2xl space-y-6">
          <p className="rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3]/70 p-4 text-sm text-[#14265B]">
            These settings are for everyone who uses the website. You can read them here. Ask a super
            admin when something must change.
          </p>
          <Card>
            <CardHeader>
              <CardTitle>Settings now</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-[#E5E7EB] text-sm">
                {rows.map(([label, value]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
                    <dt className="text-[#475569]">{label}</dt>
                    <dd className="break-all font-semibold text-[#14265B]">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
