"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function ContentBannersPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { hero, announcementBar } = state.db.publicContent;

  const [heroState, setHeroState] = React.useState(hero);
  const [barState, setBarState] = React.useState(announcementBar);
  const [saving, setSaving] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await cmsService.updatePublicContent(
        { hero: heroState, announcementBar: barState },
        `${user.firstName} ${user.lastName}`,
        user.id
      );
      toast.success("Homepage hero and announcement bar updated.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Homepage Banners">
        <form onSubmit={handleSave} className="mx-auto max-w-4xl space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Hero Banner</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField id="hb-eye" label="Eyebrow">
                <Input
                  id="hb-eye"
                  value={heroState.eyebrow}
                  onChange={(e) =>
                    setHeroState({ ...heroState, eyebrow: e.target.value })
                  }
                />
              </FormField>
              <FormField id="hb-head" label="Headline">
                <Input
                  id="hb-head"
                  value={heroState.headline}
                  onChange={(e) =>
                    setHeroState({ ...heroState, headline: e.target.value })
                  }
                />
              </FormField>
              <FormField id="hb-sub" label="Supporting text">
                <Textarea
                  id="hb-sub"
                  rows={3}
                  value={heroState.supportingText}
                  onChange={(e) =>
                    setHeroState({
                      ...heroState,
                      supportingText: e.target.value,
                    })
                  }
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="hb-p" label="Primary button label">
                  <Input
                    id="hb-p"
                    value={heroState.primaryCtaLabel}
                    onChange={(e) =>
                      setHeroState({
                        ...heroState,
                        primaryCtaLabel: e.target.value,
                      })
                    }
                  />
                </FormField>
                <FormField id="hb-s" label="Secondary button label">
                  <Input
                    id="hb-s"
                    value={heroState.secondaryCtaLabel}
                    onChange={(e) =>
                      setHeroState({
                        ...heroState,
                        secondaryCtaLabel: e.target.value,
                      })
                    }
                  />
                </FormField>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>Top Announcement Bar</CardTitle>
              <Switch
                checked={barState.enabled}
                onCheckedChange={(v) => setBarState({ ...barState, enabled: v })}
                aria-label="Enable top announcement bar"
              />
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField id="ab-text" label="Announcement message">
                <Input
                  id="ab-text"
                  value={barState.text}
                  onChange={(e) =>
                    setBarState({ ...barState, text: e.target.value })
                  }
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="ab-lbl" label="Link label">
                  <Input
                    id="ab-lbl"
                    value={barState.linkLabel}
                    onChange={(e) =>
                      setBarState({ ...barState, linkLabel: e.target.value })
                    }
                  />
                </FormField>
                <FormField id="ab-href" label="Link path">
                  <Input
                    id="ab-href"
                    value={barState.linkHref}
                    onChange={(e) =>
                      setBarState({ ...barState, linkHref: e.target.value })
                    }
                  />
                </FormField>
              </div>
            </CardContent>
          </Card>

          <PrimaryButton type="submit" loading={saving}>
            Save Banners
          </PrimaryButton>
        </form>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
