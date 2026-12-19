"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { brandConfig } from "@/lib/config/brand.config";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

const BRAND_ACCENTS = [
  { label: "Brand Blue (#14265B)", hex: "#14265B" },
  { label: "Warm Orange (#EF863E)", hex: "#EF863E" },
  { label: "Navy 700 (#1F3A7A)", hex: "#1F3A7A" },
  { label: "Orange 600 (#D9702A)", hex: "#D9702A" },
] as const;

export default function SuperAdminOrganizationPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { publicContent, programs } = state.db;

  const [vision, setVision] = React.useState(publicContent.vision);
  const [mission, setMission] = React.useState(publicContent.mission);
  const [philosophyTitle, setPhilosophyTitle] = React.useState(
    publicContent.philosophy.title
  );
  const [philosophyText, setPhilosophyText] = React.useState(
    publicContent.philosophy.text
  );
  const [previewAccent, setPreviewAccent] = React.useState<string>("#EF863E");
  const [simulatedLogoName, setSimulatedLogoName] = React.useState(
    "Songa Scholars Foundation Logo.png (Active)"
  );
  const [saving, setSaving] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    try {
      await cmsService.updatePublicContent(
        {
          vision: vision.trim(),
          mission: mission.trim(),
          philosophy: {
            ...publicContent.philosophy,
            title: philosophyTitle.trim(),
            text: philosophyText.trim(),
          },
        },
        `${actor.firstName} ${actor.lastName}`,
        actor.id
      );
      toast.success(
        "Organization identity fields updated across public pages locally state."
      );
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Organization Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3]/70 p-4 text-xs text-[#14265B]">
            <span>
              Govern {brandConfig.organizationName} core statements, programs,
              official Kigali contact details, social placeholders, and brand
              token previews.
            </span>
          </div>

          <form onSubmit={handleSave} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Vision, Mission & Core Philosophy</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField id="org-vis" label="Vision Statement" required>
                  <Textarea
                    id="org-vis"
                    rows={3}
                    value={vision}
                    onChange={(e) => setVision(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="org-mis" label="Mission Statement" required>
                  <Input
                    id="org-mis"
                    value={mission}
                    onChange={(e) => setMission(e.target.value)}
                    required
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="org-phi-t" label="Philosophy Headline">
                    <Input
                      id="org-phi-t"
                      value={philosophyTitle}
                      onChange={(e) => setPhilosophyTitle(e.target.value)}
                    />
                  </FormField>
                  <FormField id="org-phi-p" label="Philosophy Explanation">
                    <Textarea
                      id="org-phi-p"
                      rows={2}
                      value={philosophyText}
                      onChange={(e) => setPhilosophyText(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="space-y-2 pt-2">
                  <p className="text-xs font-bold text-[#14265B]">
                    Core Values (Proposed – Confirm with Songa Leadership)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {publicContent.coreValues.map((val) => (
                      <Badge key={val.id} variant="info">
                        {val.title}
                      </Badge>
                    ))}
                  </div>
                </div>

                <PrimaryButton type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Core Identity"}
                </PrimaryButton>
              </CardContent>
            </Card>
          </form>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Official Branding & Token Preview</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="flex items-center gap-4 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4">
                  <img
                    src={brandConfig.logos.officialPng}
                    alt={brandConfig.organizationName}
                    className="h-14 w-auto object-contain"
                  />
                  <div>
                    <p className="font-bold text-[#14265B]">
                      Official Foundation PNG Logo
                    </p>
                    <p className="text-xs text-[#64748B]">{simulatedLogoName}</p>
                  </div>
                </div>

                <FormField
                  id="org-logo-sim"
                  label="Simulated Logo Upload Preview"
                  hint="Select a file to simulate previewing a replacement filename without modifying disk files."
                >
                  <Input
                    id="org-logo-sim"
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setSimulatedLogoName(`${f.name} (simulated preview)`);
                        toast.info(
                          `Previewing "${f.name}" metadata in browser only.`
                        );
                      }
                    }}
                  />
                </FormField>

                <div>
                  <p className="mb-2 text-xs font-bold text-[#14265B]">
                    Accent Colour Preview (Strictly Official Brand Tokens)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {BRAND_ACCENTS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setPreviewAccent(c.hex)}
                        className="flex items-center gap-2 rounded-[8px] border border-[#E5E7EB] px-3 py-1.5 text-xs font-medium text-[#1E293B] cursor-pointer"
                        style={
                          previewAccent === c.hex
                            ? { borderColor: c.hex, backgroundColor: "#F5F6FA" }
                            : undefined
                        }
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Program Structure, Contact & Social Channels</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs text-[#1E293B]">
                <div>
                  <p className="font-bold text-[#14265B]">Official Contact</p>
                  <p className="mt-1 text-[#64748B]">
                    Location: {brandConfig.location} · Email:{" "}
                    {brandConfig.email}
                  </p>
                </div>

                <div>
                  <p className="font-bold text-[#14265B]">
                    Active Sub-Brands ({programs.length} Programs)
                  </p>
                  <ul className="mt-1 space-y-1 text-[#64748B]">
                    {programs.map((p) => (
                      <li key={p.id}>
                        • <strong>{p.name}</strong> ({p.audience})
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="font-bold text-[#14265B]">
                    Social Links (LinkedIn & Instagram)
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {brandConfig.socials.linkedin.map((s) => (
                      <Badge key={s.label} variant="neutral">
                        LinkedIn: {s.label} (Coming Soon)
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
