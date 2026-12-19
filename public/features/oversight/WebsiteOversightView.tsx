"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { RoleKey, Testimonial } from "@/types";

export function WebsiteOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { articles, testimonials, publicContent } = state.db;

  const [headline, setHeadline] = React.useState(publicContent.hero.headline);
  const [supportingText, setSupportingText] = React.useState(
    publicContent.hero.supportingText
  );
  const [whatWeDoBody, setWhatWeDoBody] = React.useState(
    publicContent.aboutStrip.whatWeDo.body
  );
  const [saving, setSaving] = React.useState(false);

  const handleSaveCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    try {
      await cmsService.updatePublicContent(
        {
          hero: {
            ...publicContent.hero,
            headline: headline.trim(),
            supportingText: supportingText.trim(),
          },
          aboutStrip: {
            ...publicContent.aboutStrip,
            whatWeDo: {
              ...publicContent.aboutStrip.whatWeDo,
              body: whatWeDoBody.trim(),
            },
          },
        },
        `${actor.firstName} ${actor.lastName}`,
        actor.id
      );
      toast.success("Public website copy updated locally store.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTestimonial = async (
    t: Testimonial,
    nextStatus: Testimonial["status"]
  ) => {
    if (!actor) return;
    try {
      await cmsService.saveTestimonial({ ...t, status: nextStatus }, actor.id);
      toast.success(`Testimonial marked as ${nextStatus}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Safeguarding check blocked update."
      );
    }
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Website Content Oversight">
        <Tabs defaultValue="copy" className="space-y-6">
          <TabsList>
            <TabsTrigger value="copy">Homepage & About Copy</TabsTrigger>
            <TabsTrigger value="articles">
              News & Articles ({articles.length})
            </TabsTrigger>
            <TabsTrigger value="testimonials">
              Testimonials ({testimonials.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="copy">
            <Card>
              <CardHeader>
                <CardTitle>Hero & About Strip Editor</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveCopy} className="space-y-4">
                  <FormField id="web-hl" label="Homepage Hero Headline" required>
                    <Input
                      id="web-hl"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="web-sub" label="Hero Supporting Text" required>
                    <Textarea
                      id="web-sub"
                      rows={3}
                      value={supportingText}
                      onChange={(e) => setSupportingText(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="web-abt" label="What We Do Summary" required>
                    <Textarea
                      id="web-abt"
                      rows={3}
                      value={whatWeDoBody}
                      onChange={(e) => setWhatWeDoBody(e.target.value)}
                      required
                    />
                  </FormField>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Publishing..." : "Save Public Website Copy"}
                  </PrimaryButton>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="articles">
            <Card>
              <CardContent className="divide-y divide-[#E5E7EB] pt-4">
                {articles.map((art) => (
                  <div
                    key={art.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#14265B]">
                        {art.title}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {art.category} ·{" "}
                        {art.publishAt
                          ? formatDate(art.publishAt)
                          : "Unscheduled"}
                      </p>
                    </div>
                    <StatusBadge status={art.status} />
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="testimonials">
            <Card>
              <CardContent className="divide-y divide-[#E5E7EB] pt-4">
                {testimonials.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="max-w-xl">
                      <p className="font-semibold text-[#14265B]">
                        {t.personName}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        &ldquo;{t.quote}&rdquo;
                      </p>
                      <div className="mt-1 flex gap-1.5">
                        <Badge
                          variant={t.consentRecorded ? "success" : "warning"}
                        >
                          {t.consentRecorded ? "Consent OK" : "No Consent"}
                        </Badge>
                        {t.isMinor && <Badge variant="danger">Minor</Badge>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={t.status} />
                      {t.status !== "approved" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleToggleTestimonial(t, "approved")}
                        >
                          Approve
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleTestimonial(t, "hidden")}
                        >
                          Hide
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
