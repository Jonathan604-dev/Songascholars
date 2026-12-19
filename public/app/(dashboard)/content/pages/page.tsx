"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils/formatters";

export default function ContentPagesEditorPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const content = state.db.publicContent;

  const [whatWeDo, setWhatWeDo] = React.useState(content.aboutStrip.whatWeDo.body);
  const [whyWeExist, setWhyWeExist] = React.useState(
    content.aboutStrip.whyWeExist.body
  );
  const [whoWeServe, setWhoWeServe] = React.useState(
    content.aboutStrip.whoWeServe.body
  );
  const [vision, setVision] = React.useState(content.vision);
  const [mission, setMission] = React.useState(content.mission);
  const [philosophyText, setPhilosophyText] = React.useState(
    content.philosophy.text
  );
  const [values, setValues] = React.useState(content.coreValues);
  const [faq, setFaq] = React.useState(content.faq);
  const [saving, setSaving] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await cmsService.updatePublicContent(
        {
          aboutStrip: {
            whatWeDo: { ...content.aboutStrip.whatWeDo, body: whatWeDo.trim() },
            whyWeExist: {
              ...content.aboutStrip.whyWeExist,
              body: whyWeExist.trim(),
            },
            whoWeServe: {
              ...content.aboutStrip.whoWeServe,
              body: whoWeServe.trim(),
            },
          },
          vision: vision.trim(),
          mission: mission.trim(),
          philosophy: {
            ...content.philosophy,
            text: philosophyText.trim(),
          },
          coreValues: values,
          faq,
        },
        `${user.firstName} ${user.lastName}`,
        user.id
      );
      toast.success("Public website copy updated locally store.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Website Pages Editor">
        <form onSubmit={handleSave} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-white px-4 py-3 text-xs text-[#64748B]">
            <span>
              Last edited by{" "}
              <strong className="text-[#14265B]">{content.lastEditedBy}</strong>{" "}
              at {formatDateTime(content.lastEditedAt)}
            </span>
            <PrimaryButton type="submit" size="sm" loading={saving}>
              Save Public Copy
            </PrimaryButton>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Home About Strip &amp; Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField id="pg-what" label="What we do">
                <Textarea
                  id="pg-what"
                  rows={2}
                  value={whatWeDo}
                  onChange={(e) => setWhatWeDo(e.target.value)}
                />
              </FormField>
              <FormField id="pg-why" label="Why we exist">
                <Textarea
                  id="pg-why"
                  rows={2}
                  value={whyWeExist}
                  onChange={(e) => setWhyWeExist(e.target.value)}
                />
              </FormField>
              <FormField id="pg-who" label="Who we serve">
                <Textarea
                  id="pg-who"
                  rows={2}
                  value={whoWeServe}
                  onChange={(e) => setWhoWeServe(e.target.value)}
                />
              </FormField>
            </CardContent>
          </Card>

          <Card className="border-2 border-[#EF863E]">
            <CardHeader className="space-y-2">
              <div className="flex items-start gap-2.5 rounded-[8px] bg-[#FDEEE3] p-3 text-xs font-bold text-[#14265B]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9702A]" />
                <span>
                  Official organizational statement – change only with leadership
                  approval.
                </span>
              </div>
              <CardTitle>Vision, Mission &amp; Philosophy</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField id="pg-vis" label="Vision">
                <Textarea
                  id="pg-vis"
                  rows={2}
                  value={vision}
                  onChange={(e) => setVision(e.target.value)}
                />
              </FormField>
              <FormField id="pg-mis" label="Mission">
                <Input
                  id="pg-mis"
                  value={mission}
                  onChange={(e) => setMission(e.target.value)}
                />
              </FormField>
              <FormField id="pg-phil" label="Philosophy text (Preparation Before Opportunity)">
                <Textarea
                  id="pg-phil"
                  rows={2}
                  value={philosophyText}
                  onChange={(e) => setPhilosophyText(e.target.value)}
                />
              </FormField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Core Values Descriptions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {values.map((val, idx) => (
                <div
                  key={val.id}
                  className="space-y-2 rounded-[10px] bg-[#F5F6FA] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#14265B]">
                      {val.title}
                    </span>
                    <Badge variant="orange">{val.proposedCopyNote}</Badge>
                  </div>
                  <Input
                    value={val.description}
                    onChange={(e) =>
                      setValues((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, description: e.target.value }
                            : item
                        )
                      )
                    }
                    aria-label={`${val.title} description`}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Starter FAQ Items ({faq.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {faq.map((item, idx) => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-[10px] border border-[#E5E7EB] p-3"
                >
                  <Input
                    value={item.question}
                    onChange={(e) =>
                      setFaq((prev) =>
                        prev.map((f, i) =>
                          i === idx ? { ...f, question: e.target.value } : f
                        )
                      )
                    }
                    aria-label={`FAQ question ${idx + 1}`}
                  />
                  <Textarea
                    rows={2}
                    value={item.answer}
                    onChange={(e) =>
                      setFaq((prev) =>
                        prev.map((f, i) =>
                          i === idx ? { ...f, answer: e.target.value } : f
                        )
                      )
                    }
                    aria-label={`FAQ answer ${idx + 1}`}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </form>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
