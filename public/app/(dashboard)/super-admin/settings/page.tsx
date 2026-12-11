"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DemoBadge } from "@/components/shared/DemoMarkers";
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
import { Switch } from "@/components/ui/switch";
import { adminService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function SuperAdminSystemSettingsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { platformSettings } = state.db;

  const [contactEmail, setContactEmail] = React.useState(
    platformSettings.organizationContactEmail
  );
  const [defaultPageSize, setDefaultPageSize] = React.useState(
    String(platformSettings.defaultPageSize)
  );
  const [reminderDays, setReminderDays] = React.useState(
    String(platformSettings.applicationReminderDays)
  );
  const [passwordMinLength, setPasswordMinLength] = React.useState(
    String(platformSettings.passwordMinLength)
  );
  const [sessionLengthDays, setSessionLengthDays] = React.useState(
    String(platformSettings.sessionLengthDays)
  );
  const [lockoutAttempts, setLockoutAttempts] = React.useState(
    String(platformSettings.lockoutAttempts)
  );
  const [coordinatorsApprove, setCoordinatorsApprove] = React.useState(
    platformSettings.coordinatorsCanApproveApplications
  );
  const [saving, setSaving] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    try {
      await adminService.updatePlatformSettings(
        {
          organizationContactEmail: contactEmail.trim(),
          defaultPageSize: Number(defaultPageSize) || 10,
          applicationReminderDays: Math.max(1, Number(reminderDays) || 7),
          passwordMinLength: Math.max(8, Number(passwordMinLength) || 8),
          sessionLengthDays: Math.max(1, Number(sessionLengthDays) || 30),
          lockoutAttempts: Math.max(3, Number(lockoutAttempts) || 5),
          coordinatorsCanApproveApplications: coordinatorsApprove,
        },
        actor.id
      );
      toast.success(
        "Demonstration settings saved locally – no server configuration was changed."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="System Settings (Demo)">
        <div className="max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EF863E]/50 bg-[#FDEEE3] p-4 text-xs text-[#14265B]">
            <strong>
              Demonstration settings – no server configuration is changed.
            </strong>
            <DemoBadge label="Client-side demo only" />
          </div>

          <form onSubmit={handleSave} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Platform & Notification Preferences</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    id="sa-set-email"
                    label="Official Contact Display Email"
                    required
                  >
                    <Input
                      id="sa-set-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      required
                    />
                  </FormField>

                  <FormField id="sa-set-ps" label="Default Table Page Size">
                    <Select
                      value={defaultPageSize}
                      onValueChange={setDefaultPageSize}
                    >
                      <SelectTrigger id="sa-set-ps">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10 rows</SelectItem>
                        <SelectItem value="20">20 rows</SelectItem>
                        <SelectItem value="50">50 rows</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="flex items-center justify-between rounded-[8px] border border-[#E5E7EB] p-3">
                  <div>
                    <p className="text-sm font-semibold text-[#14265B]">
                      Coordinators may approve applications
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Controls demo permission toggle in Roles & Permissions.
                    </p>
                  </div>
                  <Switch
                    checked={coordinatorsApprove}
                    onCheckedChange={setCoordinatorsApprove}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Authentication & Security Policy (Demo)</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField id="sa-set-pw" label="Min Password Length">
                  <Input
                    id="sa-set-pw"
                    type="number"
                    min={8}
                    max={24}
                    value={passwordMinLength}
                    onChange={(e) => setPasswordMinLength(e.target.value)}
                  />
                </FormField>
                <FormField id="sa-set-ses" label="Session Length (Days)">
                  <Input
                    id="sa-set-ses"
                    type="number"
                    min={1}
                    max={90}
                    value={sessionLengthDays}
                    onChange={(e) => setSessionLengthDays(e.target.value)}
                  />
                </FormField>
                <FormField id="sa-set-lock" label="Lockout Attempts">
                  <Input
                    id="sa-set-lock"
                    type="number"
                    min={3}
                    max={15}
                    value={lockoutAttempts}
                    onChange={(e) => setLockoutAttempts(e.target.value)}
                  />
                </FormField>
                <FormField id="sa-set-rem" label="Reminder Lead (Days)">
                  <Input
                    id="sa-set-rem"
                    type="number"
                    min={1}
                    max={60}
                    value={reminderDays}
                    onChange={(e) => setReminderDays(e.target.value)}
                  />
                </FormField>
              </CardContent>
            </Card>

            <PrimaryButton type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Demonstration Settings"}
            </PrimaryButton>
          </form>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
