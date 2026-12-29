"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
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

/** Starts the form again when the saved text arrives, so old text is never saved over it. */
export default function SuperAdminSystemSettingsPage() {
  const saved = useDemoStore((s) => s.db.platformSettings);
  return <SettingsPage key={JSON.stringify(saved)} />;
}

function SettingsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { platformSettings } = state.db;

  const [defaultPageSize, setDefaultPageSize] = React.useState(
    String(platformSettings.defaultPageSize)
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
          defaultPageSize: Number(defaultPageSize) || 10,
          sessionLengthDays: Math.max(1, Number(sessionLengthDays) || 30),
          lockoutAttempts: Math.max(3, Number(lockoutAttempts) || 5),
          coordinatorsCanApproveApplications: coordinatorsApprove,
        },
        actor.id
      );
      toast.success(
        "Settings saved."
      );
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Settings">
        <div className="max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EF863E]/50 bg-[#FDEEE3] p-4 text-xs text-[#14265B]">
            <strong>
              These settings are for everyone who uses the website.
            </strong>
          </div>

          <form onSubmit={handleSave} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Lists and applications</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sa-set-ps" label="How many rows to show in a list">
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
                      Coordinators can accept students
                    </p>
                    <p className="text-xs text-[#64748B]">
                      When this is off, only managers can accept or refuse an application.
                    </p>
                  </div>
                  <Switch
                    aria-label="Coordinators can accept students"
                    checked={coordinatorsApprove}
                    onCheckedChange={setCoordinatorsApprove}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Signing in</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <FormField id="sa-set-ses" label="Days a person stays signed in"
                  hint="For people who tick “Remember me”. Others are signed out after 7 days at most.">
                  <Input
                    id="sa-set-ses"
                    type="number"
                    min={1}
                    max={90}
                    value={sessionLengthDays}
                    onChange={(e) => setSessionLengthDays(e.target.value)}
                  />
                </FormField>
                <FormField id="sa-set-lock" label="Wrong passwords before the account locks"
                  hint="The account opens again by itself after 15 minutes.">
                  <Input
                    id="sa-set-lock"
                    type="number"
                    min={3}
                    max={15}
                    value={lockoutAttempts}
                    onChange={(e) => setLockoutAttempts(e.target.value)}
                  />
                </FormField>
              </CardContent>
            </Card>

            <PrimaryButton type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save settings"}
            </PrimaryButton>
          </form>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
