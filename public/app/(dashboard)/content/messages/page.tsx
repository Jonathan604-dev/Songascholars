"use client";

import * as React from "react";
import { Mail, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { brandConfig } from "@/lib/config/brand.config";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils/formatters";
import type { ContactMessage } from "@/types";

const STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "in_progress", label: "In Progress" },
  { value: "replied", label: "Replied" },
  { value: "closed", label: "Closed" },
];

const TOPIC_OPTIONS: Array<{
  value: ContactMessage["topic"];
  label: string;
}> = [
  { value: "General", label: "General" },
  { value: "Programs", label: "Programs" },
  { value: "Partnership", label: "Partnership" },
  { value: "Volunteering", label: "Volunteering" },
  { value: "Media", label: "Media" },
  { value: "Stories", label: "Stories" },
  { value: "Scrunchies Order", label: "Scrunchies Order" },
];

export default function ContentMessagesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { contactMessages, users } = state.db;

  const staffUsers = React.useMemo(
    () =>
      users.filter(
        (u) => u.role !== "applicant" && u.role !== "participant"
      ),
    [users]
  );

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string[]>([]);
  const [topicFilter, setTopicFilter] = React.useState<string[]>([]);
  const [selected, setSelected] = React.useState<ContactMessage | null>(null);

  const [editStatus, setEditStatus] =
    React.useState<ContactMessage["status"]>("new");
  const [assignedTo, setAssignedTo] = React.useState("unassigned");
  const [internalNotes, setInternalNotes] = React.useState("");
  const [replyDraft, setReplyDraft] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openMessage = (msg: ContactMessage) => {
    setSelected(msg);
    setEditStatus(msg.status);
    setAssignedTo(msg.assignedTo ?? "unassigned");
    setInternalNotes(msg.internalNotes ?? "");
    setReplyDraft(
      `Hello ${msg.name},\n\nThank you for contacting ${brandConfig.organizationName} regarding "${msg.subject}".\n\nWarm regards,\nSonga Communications Team`
    );
  };

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return contactMessages.filter((m) => {
      if (statusFilter.length > 0 && !statusFilter.includes(m.status)) {
        return false;
      }
      if (topicFilter.length > 0 && !topicFilter.includes(m.topic)) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q)
      );
    });
  }, [contactMessages, query, statusFilter, topicFilter]);

  const handleSaveChanges = async (markReplied: boolean) => {
    if (!user || !selected) return;
    setSaving(true);
    try {
      const nextStatus: ContactMessage["status"] = markReplied
        ? "replied"
        : editStatus;
      const mergedNotes = markReplied
        ? [
            internalNotes.trim(),
            `[Simulated reply recorded ${new Date().toISOString()}]: ${replyDraft.trim()}`,
          ]
            .filter(Boolean)
            .join("\n\n")
        : internalNotes.trim();

      await cmsService.updateContactMessage(
        selected.id,
        {
          status: nextStatus,
          assignedTo: assignedTo === "unassigned" ? undefined : assignedTo,
          internalNotes: mergedNotes || undefined,
        },
        user.id
      );

      toast.success(
        markReplied
          ? "Message marked as replied locally inbox (no email sent automatically)."
          : "Inquiry status and internal notes updated."
      );
      setSelected(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const staffNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const s of staffUsers) {
      map.set(s.id, `${s.firstName} ${s.lastName}`);
    }
    return map;
  }, [staffUsers]);

  const columns: ColumnDef<ContactMessage>[] = [
    {
      accessorKey: "name",
      header: "Sender",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">{row.original.name}</p>
          <p className="text-xs text-[#64748B]">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: "topic",
      header: "Topic",
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.topic === "Scrunchies Order" ? "orange" : "neutral"
          }
        >
          {row.original.topic}
        </Badge>
      ),
    },
    {
      accessorKey: "subject",
      header: "Subject",
      cell: ({ row }) => (
        <p className="line-clamp-2 max-w-xs text-xs font-medium text-[#1E293B]">
          {row.original.subject}
        </p>
      ),
    },
    {
      accessorKey: "assignedTo",
      header: "Assigned To",
      cell: ({ row }) => (
        <span className="text-xs text-[#64748B]">
          {row.original.assignedTo
            ? staffNameById.get(row.original.assignedTo) ??
              row.original.assignedTo
            : "Unassigned"}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "Received",
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openMessage(row.original)}
        >
          <MessageSquare className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Review
        </Button>
      ),
    },
  ];

  const mailtoHref = selected
    ? `mailto:${selected.email}?subject=${encodeURIComponent(`Re: ${selected.subject}`)}&body=${encodeURIComponent(replyDraft)}`
    : `mailto:${brandConfig.email}`;

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Contact & Inquiry Inbox">
        <p className="mb-4 text-sm text-[#64748B]">
          Triage public messages, scrunchies order inquiries, media requests, and partnership outreach.
        </p>
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search sender, email, subject..."
          />
          <FilterDropdown
            label="Status"
            options={STATUS_OPTIONS}
            selected={statusFilter}
            onChange={setStatusFilter}
          />
          <FilterDropdown
            label="Topic"
            options={TOPIC_OPTIONS}
            selected={topicFilter}
            onChange={setTopicFilter}
          />
        </div>

        <DataTable
          data={filtered}
          columns={columns}
          emptyTitle="No contact inquiries"
          emptyDescription="Messages submitted through the public Contact or Scrunchies forms appear here."
        />

        <Dialog
          open={Boolean(selected)}
          onOpenChange={(next) => !next && setSelected(null)}
        >
          <DialogContent className="max-w-2xl">
            {selected && (
              <>
                <DialogHeader>
                  <DialogTitle>{selected.subject}</DialogTitle>
                  <DialogDescription>
                    From {selected.name} ({selected.email}
                    {selected.phone ? ` · ${selected.phone}` : ""}) · Topic:{" "}
                    {selected.topic}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                  <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 text-sm text-[#1E293B]">
                    {selected.message}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Status" id="msg-status">
                      <Select
                        value={editStatus}
                        onValueChange={(v) =>
                          setEditStatus(v as ContactMessage["status"])
                        }
                      >
                        <SelectTrigger id="msg-status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>

                    <FormField label="Assign To Staff" id="msg-assign">
                      <Select value={assignedTo} onValueChange={setAssignedTo}>
                        <SelectTrigger id="msg-assign">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">Unassigned</SelectItem>
                          {staffUsers.map((staff) => (
                            <SelectItem key={staff.id} value={staff.id}>
                              {staff.firstName} {staff.lastName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>
                  </div>

                  <FormField label="Internal Notes" id="msg-notes">
                    <Textarea
                      id="msg-notes"
                      rows={3}
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="Internal triage notes (not shared publicly)..."
                    />
                  </FormField>

                  <FormField
                    label="Simulated Reply Draft"
                    id="msg-reply"
                    hint={`Simulated replies update status only. To send an actual email, use your mail client via ${brandConfig.email}.`}
                  >
                    <Textarea
                      id="msg-reply"
                      rows={4}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                    />
                  </FormField>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <a
                      href={mailtoHref}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14265B] underline hover:text-[#EF863E]"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      Open in Email App ({brandConfig.email})
                    </a>

                    <div className="flex flex-wrap gap-2">
                      <SecondaryButton
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveChanges(false)}
                      >
                        Save Status & Notes
                      </SecondaryButton>
                      <PrimaryButton
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveChanges(true)}
                      >
                        {saving ? "Saving..." : "Save Simulated Reply"}
                      </PrimaryButton>
                    </div>
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
