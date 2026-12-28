"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
import { StaffAnswer } from "@/features/support/StaffAnswer";
import { brandConfig } from "@/lib/config/brand.config";
import { refreshAfterStaffWrite } from "@/lib/api/staff-sync";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils/formatters";
import type { ContactMessage, RoleKey } from "@/types";
import { useChanged } from "@/lib/hooks/useChanged";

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
  { value: "Support", label: "Help requests" },
];

export function MessagesOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin" | "content_editor">;
}) {
  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Help & Contact">
        <React.Suspense>
          <ContactInbox />
        </React.Suspense>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

function ContactInbox() {
  const router = useRouter();
  const pathname = usePathname();
  const requested = useSearchParams().get("request");
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { contactMessages, users } = state.db;

  const staffUsers = React.useMemo(
    () =>
      users.filter((u) => u.role !== "applicant" && u.role !== "participant"),
    [users]
  );

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string[]>([]);
  const [topicFilter, setTopicFilter] = React.useState<string[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  // Always the newest version, also when it changes while it is open
  const selected = contactMessages.find((m) => m.id === selectedId) ?? null;
  const isHelp = selected?.topic === "Support";
  const [editStatus, setEditStatus] =
    React.useState<ContactMessage["status"]>("new");
  const [assignedTo, setAssignedTo] = React.useState("unassigned");
  const [internalNotes, setInternalNotes] = React.useState("");
  const [replyDraft, setReplyDraft] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const staffNameById = React.useMemo(
    () =>
      new Map(staffUsers.map((s) => [s.id, `${s.firstName} ${s.lastName}`])),
    [staffUsers]
  );

  const openMessage = (msg: ContactMessage) => {
    setSelectedId(msg.id);
    setEditStatus(msg.status);
    setAssignedTo(msg.assignedTo ?? "unassigned");
    setInternalNotes(msg.internalNotes ?? "");
    setReplyDraft(
      `Hello ${msg.name},\n\nThank you for contacting ${brandConfig.organizationName} regarding "${msg.subject}".\n\nWarm regards,\nSonga Team`
    );
  };
  const close = () => {
    setSelectedId(null);
    if (requested) router.replace(pathname, { scroll: false });
  };

  // Opened from a notification
  const requestedMessage = contactMessages.find((m) => m.id === requested);
  const openedFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!requestedMessage) {
      openedFor.current = null;
    } else if (openedFor.current !== requestedMessage.id) {
      openedFor.current = requestedMessage.id;
      openMessage(requestedMessage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedMessage?.id]);

  // An answer or the learner can change the status while the window is open
  const liveStatus = selected?.status;
  if (useChanged(liveStatus) && liveStatus) setEditStatus(liveStatus);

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
    if (!actor || !selected) return;
    setSaving(true);
    try {
      await cmsService.updateContactMessage(
        selected.id,
        {
          status: markReplied ? "replied" : editStatus,
          assignedTo: assignedTo === "unassigned" ? undefined : assignedTo,
          internalNotes: markReplied
            ? [
                internalNotes.trim(),
                `[Reply ${new Date().toISOString()}]: ${replyDraft.trim()}`,
              ]
                .filter(Boolean)
                .join("\n\n")
            : internalNotes.trim() || undefined,
        },
        actor.id
      );
      toast.success(
        markReplied
          ? "Marked as replied. This does not send an email."
          : "Saved."
      );
      close();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<ContactMessage>[] = [
    {
      accessorKey: "name",
      header: "Sender",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">{row.original.name}</p>
          <p className="text-xs text-[#64748B]">{row.original.email}</p>
          {row.original.phone && (
            <p className="text-xs text-[#64748B]">{row.original.phone}</p>
          )}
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
          {row.original.topic === "Support" ? "Help request" : row.original.topic}
        </Badge>
      ),
    },
    {
      accessorKey: "subject",
      header: "Subject & Message",
      cell: ({ row }) => (
        <div className="max-w-xs">
          <p className="font-semibold text-[#14265B]">{row.original.subject}</p>
          <p className="line-clamp-1 text-xs text-[#64748B]">
            {row.original.message}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "assignedTo",
      header: "Assigned",
      cell: ({ row }) =>
        row.original.assignedTo
          ? staffNameById.get(row.original.assignedTo) ?? row.original.assignedTo
          : "Unassigned",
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
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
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
            compact={state.compactTables}
            emptyTitle="No contact inquiries"
            emptyDescription="Submitted contact messages appear here."
          />

          <Dialog
            open={Boolean(selected)}
            onOpenChange={(next) => !next && close()}
          >
            <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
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
                    {isHelp ? (
                      <StaffAnswer
                        key={selected.id}
                        ticketId={selected.id}
                        learnerName={selected.name}
                        onAnswered={() => void refreshAfterStaffWrite()}
                      />
                    ) : (
                      <div className="whitespace-pre-line break-words rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 text-sm text-[#1E293B]">
                        {selected.message}
                      </div>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField id="ov-msg-stat" label="Status">
                        <Select
                          value={editStatus}
                          onValueChange={(v) =>
                            setEditStatus(v as ContactMessage["status"])
                          }
                        >
                          <SelectTrigger id="ov-msg-stat">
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
                      <FormField id="ov-msg-assign" label="Assign Staff">
                        <Select
                          value={assignedTo}
                          onValueChange={setAssignedTo}
                        >
                          <SelectTrigger id="ov-msg-assign">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned">
                              Unassigned
                            </SelectItem>
                            {staffUsers.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.firstName} {s.lastName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormField>
                    </div>
                    <FormField id="ov-msg-notes" label="Internal Notes">
                      <Textarea
                        id="ov-msg-notes"
                        rows={2}
                        value={internalNotes}
                        onChange={(e) => setInternalNotes(e.target.value)}
                      />
                    </FormField>
                    {!isHelp && (
                      <FormField
                        id="ov-msg-reply"
                        label="Your reply (saved as a note)"
                        hint="This does not send an email. Use the email link below to send it."
                      >
                        <Textarea
                          id="ov-msg-reply"
                          rows={3}
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                        />
                      </FormField>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <a
                        href={mailtoHref}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14265B] underline hover:text-[#EF863E]"
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        Write an email to {selected.email}
                      </a>
                      <div className="flex gap-2">
                        <SecondaryButton
                          type="button"
                          disabled={saving}
                          onClick={() => handleSaveChanges(false)}
                        >
                          {isHelp ? "Save status and notes" : "Save Notes"}
                        </SecondaryButton>
                        {!isHelp && (
                          <PrimaryButton
                            type="button"
                            disabled={saving}
                            onClick={() => handleSaveChanges(true)}
                          >
                            Mark as replied
                          </PrimaryButton>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>
  );
}
