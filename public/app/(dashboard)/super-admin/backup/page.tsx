"use client";

import * as React from "react";
import { Download, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { parseAndValidateBackupJson } from "@/features/oversight/backup-schema";
import { siteConfig } from "@/lib/config/site.config";
import { auditService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function SuperAdminBackupPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);

  const [resetOpen, setResetOpen] = React.useState(false);
  const [importError, setImportError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: "Songa Scholars Foundation application (Frontend-Only)",
      schemaVersion: "songa-demo-v1",
      db: state.db,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `songa-browser-copy-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    if (actor) {
      auditService.log({
        userId: actor.id,
        action: "export",
        module: "backup",
        description:
          "Exported full application dataset as JSON (local client download only)",
        status: "success",
      });
    }
    toast.success(
      "Copy downloaded. This is not a full backup."
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const validation = parseAndValidateBackupJson(text);
    if (!validation.ok) {
      setImportError(validation.error);
      toast.error("Invalid backup dataset JSON.");
      return;
    }

    state.importDatabase(validation.data);
    if (actor) {
      auditService.log({
        userId: actor.id,
        action: "create",
        module: "backup",
        description: `Imported Zod-validated JSON snapshot (${file.name})`,
        status: "success",
      });
    }
    toast.success("dataset imported into browser storage.");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleResetDemo = () => {
    state.resetDemoData();
    toast.success("All application records restored to seed defaults.");
    setResetOpen(false);
  };

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Backup & Data Management">
        <div className="max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EF863E]/50 bg-[#FDEEE3] p-4 text-xs text-[#14265B]">
            <span>
              This page is not a full backup. It downloads only the records that this
              browser has loaded. Full backups and restores are done in the Neon
              account where the data is kept.
            </span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Download a copy (JSON)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-[#64748B]">
              <p>
                The file can contain personal information, so keep it in a safe place.
              </p>
              <PrimaryButton type="button" onClick={handleExportJson}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Download copy
              </PrimaryButton>
            </CardContent>
          </Card>

          {siteConfig.demoMode && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Import JSON Dataset (Zod Validated)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-[#64748B]">
                  <p>
                    Restore a previously exported JSON dataset. Files are strictly
                    validated client-side with Zod before modifying store state.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      aria-label="Import dataset JSON"
                      onChange={handleImportFile}
                      className="max-w-sm"
                    />
                    <span className="inline-flex items-center gap-1 text-xs text-[#14265B]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      JSON only
                    </span>
                  </div>
                  {importError && (
                    <p
                      role="alert"
                      className="rounded-[8px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]"
                    >
                      {importError}
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#B91C1C]">
                <CardHeader>
                  <CardTitle className="text-[#B91C1C]">
                    Reset Database to Seed State
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-[#64748B]">
                  <p>
                    Clears all browser edits made across portals and resets users,
                    applications, transactions, and website content to initial seed
                    values.
                  </p>
                  <SecondaryButton
                    type="button"
                    onClick={() => setResetOpen(true)}
                    className="border-[#B91C1C]/40 text-[#B91C1C] hover:bg-[#FEE2E2]"
                  >
                    <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    Reset Data
                  </SecondaryButton>
                </CardContent>
              </Card>
            </>
          )}

          <ConfirmationDialog
            open={resetOpen}
            onOpenChange={setResetOpen}
            title="Reset All application Data"
            description="This will discard all local edits in songa-demo-v1 and restore seed records."
            typedConfirmationText="RESET"
            confirmLabel="Reset Seed Data"
            variant="destructive"
            onConfirm={handleResetDemo}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
