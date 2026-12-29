"use client";

import * as React from "react";
import { Download, Monitor, Send, Smartphone, Users } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { siteConfig } from "@/lib/config/site.config";
import { brandConfig } from "@/lib/config/brand.config";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate } from "@/lib/utils/formatters";
import type { NewsletterSubscriber } from "@/types";

export default function ContentNewsletterPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { newsletterSubscribers } = state.db;

  const [query, setQuery] = React.useState("");
  const [previewMode, setPreviewMode] = React.useState<"desktop" | "mobile">(
    "desktop"
  );
  const [subject, setSubject] = React.useState(
    "Songa Scholars Foundation: 2027 Preparation Updates"
  );
  const [preheader, setPreheader] = React.useState(
    "Preparation Before Opportunity — Academy cohorts and Girls Initiative news."
  );
  const [headline, setHeadline] = React.useState(
    "Preparing Young Africans for 2027"
  );
  const [body, setBody] = React.useState(
    "Thank you for following Songa Scholars Foundation in Kigali, Rwanda. Review our open 2027 Leadership Academy preparations, Girls Initiative craft updates, and upcoming community milestones."
  );
  const [sending, setSending] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const activeSubscribers = React.useMemo(
    () =>
      newsletterSubscribers.filter((s) => s.status === "subscribed").length,
    [newsletterSubscribers]
  );

  const filteredSubscribers = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return newsletterSubscribers;
    return newsletterSubscribers.filter((s) =>
      s.email.toLowerCase().includes(q)
    );
  }, [newsletterSubscribers, query]);

  const handleExportCsv = () => {
    exportToCsv("newsletter-subscribers", filteredSubscribers, [
      { header: "Email", accessor: (r) => r.email },
      { header: "Status", accessor: (r) => r.status },
      { header: "Subscribed At", accessor: (r) => formatDate(r.subscribedAt) },
    ]);
    toast.success("Subscribers CSV downloaded.");
  };

  const handleUnsubscribe = async (sub: NewsletterSubscriber) => {
    if (!user) return;
    await cmsService.unsubscribeSubscriber(sub.id, user.id);
    toast.success(`${sub.email} unsubscribed.`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3 || body.trim().length < 10) {
      toast.error("Please write a subject and a longer newsletter text.");
      return;
    }
    setConfirmOpen(true);
  };

  const handleSend = async () => {
    if (!user) return;
    setSending(true);
    try {
      const count = await cmsService.sendNewsletter(
        {
          subject: subject.trim(),
          preheader: preheader.trim(),
          headline: headline.trim(),
          body: body.trim(),
        },
        user.id
      );
      toast.success(
        siteConfig.demoMode
          ? `Marked as sent here (${count} subscribed contacts) – no emails were delivered.`
          : `Sending to ${count} subscribers. You will get a notification when it is finished.`
      );
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not send. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const columns: ColumnDef<NewsletterSubscriber>[] = [
    {
      accessorKey: "email",
      header: "Subscriber Email",
      cell: ({ row }) => (
        <span className="font-medium text-[#14265B]">
          {row.original.email}
        </span>
      ),
    },
    {
      accessorKey: "subscribedAt",
      header: "Subscribed",
      cell: ({ row }) => formatDate(row.original.subscribedAt),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) =>
        row.original.status === "subscribed" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleUnsubscribe(row.original)}
          >
            Unsubscribe
          </Button>
        ) : (
          <span className="text-xs text-[#64748B]">Unsubscribed</span>
        ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Newsletter Studio">
        <p className="mb-4 text-sm text-[#64748B]">
          Manage subscribers, and write and preview a newsletter.
        </p>
        <div className="mb-6 rounded-[10px] border border-[#1D4ED8]/25 bg-[#DBEAFE]/50 p-4 text-xs text-[#1E3A8A]">
          Every email has an unsubscribe link. Drafts are not saved when you leave
          this page.
        </div>

        <Tabs defaultValue="subscribers" className="space-y-6">
          <TabsList>
            <TabsTrigger value="subscribers">
              <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Subscribers ({activeSubscribers} active)
            </TabsTrigger>
            <TabsTrigger value="compose">
              <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Draft & Preview
            </TabsTrigger>
          </TabsList>

          <TabsContent value="subscribers" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search subscriber email..."
              />
              <SecondaryButton type="button" onClick={handleExportCsv}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Export Subscribers CSV
              </SecondaryButton>
            </div>

            <DataTable enableSearch={false}
              data={filteredSubscribers}
              columns={columns}
              emptyTitle="No subscribers found"
              emptyDescription="No matching email addresses in the platform subscriber list."
            />
          </TabsContent>

          <TabsContent value="compose">
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Compose Newsletter Draft</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <FormField label="Email Subject" id="nl-subj" required>
                      <Input
                        id="nl-subj"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        required
                      />
                    </FormField>
                    <FormField label="Preheader Text" id="nl-pre">
                      <Input
                        id="nl-pre"
                        value={preheader}
                        onChange={(e) => setPreheader(e.target.value)}
                      />
                    </FormField>
                    <FormField label="Headline" id="nl-head" required>
                      <Input
                        id="nl-head"
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        required
                      />
                    </FormField>
                    <FormField label="Newsletter Body" id="nl-body" required>
                      <Textarea
                        id="nl-body"
                        rows={7}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        required
                      />
                    </FormField>
                    <div className="flex items-center justify-between pt-2">
                      <Badge variant="orange">
                        Target: {activeSubscribers} active subscribers
                      </Badge>
                      <PrimaryButton type="submit" disabled={sending || activeSubscribers === 0}>
                        <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        {sending ? "Sending..." : siteConfig.demoMode ? "Simulate Send" : "Send newsletter"}
                      </PrimaryButton>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle>Live Preview</CardTitle>
                  <div className="flex items-center gap-1 rounded-[8px] border border-[#E5E7EB] p-1">
                    <Button
                      type="button"
                      variant={
                        previewMode === "desktop" ? "secondary" : "ghost"
                      }
                      size="sm"
                      onClick={() => setPreviewMode("desktop")}
                      aria-label="Desktop preview"
                    >
                      <Monitor className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant={previewMode === "mobile" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setPreviewMode("mobile")}
                      aria-label="Mobile preview"
                    >
                      <Smartphone className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex justify-center rounded-[10px] bg-[#F5F6FA] p-4">
                    <div
                      className={
                        previewMode === "mobile"
                          ? "w-[320px] rounded-[10px] border border-[#E5E7EB] bg-white shadow-sm"
                          : "w-full rounded-[10px] border border-[#E5E7EB] bg-white shadow-sm"
                      }
                    >
                      <div className="border-b border-[#E5E7EB] px-4 py-3 text-xs text-[#64748B]">
                        <p className="font-semibold text-[#14265B]">
                          Subject: {subject || "(No subject)"}
                        </p>
                        {preheader && <p className="mt-0.5">{preheader}</p>}
                      </div>
                      <div className="flex items-center gap-3 bg-[#14265B] px-5 py-4 text-white">
                        <img
                          src={brandConfig.logos.officialPng}
                          alt={brandConfig.organizationName}
                          className="h-9 w-9 rounded bg-white p-1 object-contain"
                        />
                        <div>
                          <p className="text-sm font-bold">
                            {brandConfig.organizationName}
                          </p>
                          <p className="text-[11px] text-[#F4B183]">
                            {brandConfig.philosophy}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-3 p-5">
                        <h3 className="font-display text-lg font-bold text-[#14265B]">
                          {headline || "Newsletter Headline"}
                        </h3>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-[#1E293B]">
                          {body}
                        </p>
                        <div className="pt-2">
                          <span className="inline-block rounded-[8px] bg-[#EF863E] px-4 py-2 text-xs font-bold text-white">
                            Explore Songa Programs
                          </span>
                        </div>
                      </div>
                      <div className="border-t border-[#E5E7EB] px-5 py-3 text-[11px] text-[#64748B]">
                        {brandConfig.organizationName} · {brandConfig.location}{" "}
                        · {brandConfig.email}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        <ConfirmationDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Send this newsletter?"
          description={`"${subject.trim()}" will be emailed to ${activeSubscribers} subscribers. This cannot be undone.`}
          confirmLabel="Send now"
          onConfirm={handleSend}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
