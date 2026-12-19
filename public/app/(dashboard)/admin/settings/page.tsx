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
import { adminService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function AdminSettingsPage() {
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
  const [saving, setSaving] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !contactEmail.trim()) {
      toast.error("Organization contact email is required.");
      return;
    }
    setSaving(true);
    try {
      await adminService.updatePlatformSettings(
        {
          organizationContactEmail: contactEmail.trim(),
          defaultPageSize: Number(defaultPageSize) || 10,
          applicationReminderDays: Math.max(1, Number(reminderDays) || 7),
        },
        actor.id
      );
      toast.success("Administrator preferences saved locally.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Platform Preferences (Admin)">
        <div className="max-w-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3]/70 p-4 text-xs text-[#14265B]">
            <span>
              <strong>Demonstration Settings:</strong> Changes persist locally
              in your browser — no server configuration is modified.
            </span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Organization & Table Defaults</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <FormField
                  id="adm-set-email"
                  label="Organization Contact Display Email"
                  required
                >
                  <Input
                    id="adm-set-email"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    required
                  />
                </FormField>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-set-page" label="Default Table Page Size">
                    <Select
                      value={defaultPageSize}
                      onValueChange={setDefaultPageSize}
                    >
                      <SelectTrigger id="adm-set-page">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10 rows per page</SelectItem>
                        <SelectItem value="20">20 rows per page</SelectItem>
                        <SelectItem value="50">50 rows per page</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField
                    id="adm-set-rem"
                    label="Deadline Reminder Lead (Days)"
                    required
                  >
                    <Input
                      id="adm-set-rem"
                      type="number"
                      min={1}
                      max={60}
                      value={reminderDays}
                      onChange={(e) => setReminderDays(e.target.value)}
                      required
                    />
                  </FormField>
                </div>

                <PrimaryButton type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Platform Preferences"}
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
