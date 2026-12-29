"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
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

type WebsiteViewProps = {
  role: Extract<RoleKey, "admin" | "super_admin">;
};

/** Starts the form again when the saved text arrives, so old text is never saved over it. */
export function WebsiteOversightView({ role }: WebsiteViewProps) {
  const saved = useDemoStore((s) => s.db.publicContent);
  return <WebsiteView key={JSON.stringify(saved)} role={role} />;
}

function WebsiteView({ role }: WebsiteViewProps) {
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
      toast.success("Website text updated.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const [toShow, setToShow] = React.useState<Testimonial | null>(null);

  const handleToggleTestimonial = async (
    t: Testimonial,
    nextStatus: Testimonial["status"]
  ) => {
    if (!actor) return;
    try {
      await cmsService.saveTestimonial(
        nextStatus === "approved"
          ? // The person said yes to both checks in the question on screen.
            { ...t, status: nextStatus, consentRecorded: true, verified: true }
          : { ...t, status: nextStatus },
        actor.id
      );
      setToShow(null);
      toast.success(nextStatus === "approved" ? "The story is now on the website." : "The story is hidden.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save. Please try again."
      );
    }
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Website">
        <Tabs defaultValue="copy" className="space-y-6">
          <TabsList>
            <TabsTrigger value="copy">Home page texts</TabsTrigger>
            <TabsTrigger value="articles">
              News ({articles.length})
            </TabsTrigger>
            <TabsTrigger value="testimonials">
              Stories from people ({testimonials.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="copy">
            <Card>
              <CardHeader>
                <CardTitle>Words on the home page</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveCopy} className="space-y-4">
                  <FormField id="web-hl" label="Big title at the top" required>
                    <Input
                      id="web-hl"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="web-sub" label="Text under the title" required>
                    <Textarea
                      id="web-sub"
                      rows={3}
                      value={supportingText}
                      onChange={(e) => setSupportingText(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="web-abt" label="What we do, in short" required>
                    <Textarea
                      id="web-abt"
                      rows={3}
                      value={whatWeDoBody}
                      onChange={(e) => setWhatWeDoBody(e.target.value)}
                      required
                    />
                  </FormField>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Publishing..." : "Save"}
                  </PrimaryButton>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="articles">
            <Card>
              <CardContent className="divide-y divide-[#E5E7EB] pt-4">
                {articles.length === 0 && (
                  <p className="py-6 text-center text-sm text-[#64748B]">
                    No news yet. News written by the website editor shows here.
                  </p>
                )}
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
                          : "No date yet"}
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
                {testimonials.length === 0 && (
                  <p className="py-6 text-center text-sm text-[#64748B]">
                    No stories yet. When someone sends a story, you can accept it here.
                  </p>
                )}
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
                          {t.consentRecorded ? "They agreed" : "They did not agree yet"}
                        </Badge>
                        {t.isMinor && <Badge variant="danger">Under 18</Badge>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={t.status} />
                      {t.isMinor && t.status !== "approved" ? (
                        <span className="text-xs text-[#64748B]">
                          Cannot go on the website
                        </span>
                      ) : t.status !== "approved" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setToShow(t)}
                        >
                          Show on the website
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
        <ConfirmationDialog
          open={toShow !== null}
          onOpenChange={(open) => !open && setToShow(null)}
          title="Show this story on the website?"
          description={`Say yes only if the story is true and ${toShow?.personName ?? "this person"} agreed that everyone can read it.`}
          confirmLabel="Yes, show it"
          onConfirm={() => {
            if (toShow) void handleToggleTestimonial(toShow, "approved");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
