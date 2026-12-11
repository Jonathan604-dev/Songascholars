"use client";

import * as React from "react";
import { Plus, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { Testimonial } from "@/types";

export default function ContentTestimonialsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { testimonials, programs } = state.db;

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Testimonial | null>(null);
  const [personName, setPersonName] = React.useState("");
  const [role, setRole] = React.useState("");
  const [programId, setProgramId] = React.useState("none");
  const [quote, setQuote] = React.useState("");
  const [consentRecorded, setConsentRecorded] = React.useState(false);
  const [verified, setVerified] = React.useState(false);
  const [isMinor, setIsMinor] = React.useState(false);
  const [status, setStatus] = React.useState<Testimonial["status"]>("pending");
  const [saving, setSaving] = React.useState(false);

  const openNew = () => {
    setEditing(null);
    setPersonName("");
    setRole("");
    setProgramId("none");
    setQuote("");
    setConsentRecorded(false);
    setVerified(false);
    setIsMinor(false);
    setStatus("pending");
    setOpen(true);
  };

  const openEdit = (t: Testimonial) => {
    setEditing(t);
    setPersonName(t.personName);
    setRole(t.role ?? "");
    setProgramId(t.programId ?? "none");
    setQuote(t.quote);
    setConsentRecorded(t.consentRecorded);
    setVerified(t.verified);
    setIsMinor(Boolean(t.isMinor));
    setStatus(t.status);
    setOpen(true);
  };

  const safeguardingViolationReason = React.useMemo(() => {
    if (status !== "approved") return null;
    if (isMinor) {
      return "Minors' testimonials cannot be approved for public display.";
    }
    if (!consentRecorded || !verified) {
      return "Both written consent and leadership verification must be recorded before publishing.";
    }
    return null;
  }, [consentRecorded, isMinor, status, verified]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !personName.trim() || !quote.trim()) {
      toast.error("Person name and quote are required.");
      return;
    }
    setSaving(true);
    try {
      await cmsService.saveTestimonial(
        {
          id: editing?.id,
          personName: personName.trim(),
          role: role.trim() || undefined,
          programId: programId === "none" ? undefined : programId,
          quote: quote.trim(),
          consentRecorded,
          verified,
          isMinor,
          status,
        },
        user.id
      );
      toast.success(
        editing ? "Testimonial updated." : "Testimonial added to review queue."
      );
      setOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save testimonial."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (
    item: Testimonial,
    nextStatus: Testimonial["status"]
  ) => {
    if (!user) return;
    try {
      await cmsService.saveTestimonial(
        {
          ...item,
          status: nextStatus,
        },
        user.id
      );
      toast.success(
        nextStatus === "approved"
          ? "Testimonial approved for publication."
          : "Testimonial hidden from public view."
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to update status."
      );
    }
  };

  const columns: ColumnDef<Testimonial>[] = [
    {
      accessorKey: "personName",
      header: "Contributor",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">
            {row.original.personName}
          </p>
          <p className="text-xs text-[#64748B]">
            {row.original.role ?? "Community Member"}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "quote",
      header: "Quote",
      cell: ({ row }) => (
        <p className="line-clamp-2 max-w-md text-xs text-[#1E293B]">
          &ldquo;{row.original.quote}&rdquo;
        </p>
      ),
    },
    {
      id: "safeguarding",
      header: "Safeguarding Checks",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge variant={row.original.consentRecorded ? "success" : "warning"}>
            {row.original.consentRecorded ? "Consent Recorded" : "No Consent"}
          </Badge>
          <Badge variant={row.original.verified ? "info" : "neutral"}>
            {row.original.verified ? "Verified" : "Unverified"}
          </Badge>
          {row.original.isMinor && <Badge variant="danger">Minor</Badge>}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openEdit(row.original)}
          >
            Edit
          </Button>
          {row.original.status !== "approved" ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleQuickStatus(row.original, "approved")}
            >
              Approve
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleQuickStatus(row.original, "hidden")}
            >
              Hide
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Testimonials & Stories">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#64748B]">
            Manage participant and partner quotes with strict safeguarding and consent enforcement.
          </p>
          <PrimaryButton type="button" onClick={openNew}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Add Testimonial
          </PrimaryButton>
        </div>
        <div className="mb-6 flex items-start gap-3 rounded-[10px] border border-[#B45309]/30 bg-[#FEF3C7]/60 p-4 text-sm text-[#78350F]">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]"
            aria-hidden="true"
          />
          <div>
            <p className="font-bold">Safeguarding & Consent Policy</p>
            <p className="mt-0.5 text-xs leading-relaxed">
              No testimonial is published without both recorded written consent
              and leadership verification. Minors&apos; testimonials (ages 15–17)
              are permanently blocked from public publication.
            </p>
          </div>
        </div>

        <DataTable
          data={testimonials}
          columns={columns}
          emptyTitle="No testimonials recorded"
          emptyDescription="Add verified testimonials here once written consent is documented."
        />

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Testimonial" : "Add Testimonial"}
              </DialogTitle>
              <DialogDescription>
                Record consent and verification metadata before approving any
                quote for public visibility.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Contributor Name" id="tst-name" required>
                  <Input
                    id="tst-name"
                    value={personName}
                    onChange={(e) => setPersonName(e.target.value)}
                    placeholder="e.g. Aline Mukamana"
                    required
                  />
                </FormField>
                <FormField label="Role / Cohort" id="tst-role">
                  <Input
                    id="tst-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. 2027 Fellow"
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Linked Program" id="tst-program">
                  <Select value={programId} onValueChange={setProgramId}>
                    <SelectTrigger id="tst-program">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General / Foundation</SelectItem>
                      {programs.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Publication Status" id="tst-status">
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as Testimonial["status"])}
                  >
                    <SelectTrigger id="tst-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending Review</SelectItem>
                      <SelectItem value="approved">
                        Approved (Public)
                      </SelectItem>
                      <SelectItem value="hidden">Hidden</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <FormField label="Quote" id="tst-quote" required>
                <Textarea
                  id="tst-quote"
                  rows={4}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder="Enter exact approved quote..."
                  required
                />
              </FormField>

              <div className="space-y-2.5 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-3.5">
                <p className="text-xs font-bold text-[#14265B]">
                  Verification & Safeguarding Checklist
                </p>
                <label className="flex items-center gap-2.5 text-sm text-[#1E293B]">
                  <Checkbox
                    checked={consentRecorded}
                    onCheckedChange={(v) => setConsentRecorded(Boolean(v))}
                  />
                  <span>Written publication consent is on file</span>
                </label>
                <label className="flex items-center gap-2.5 text-sm text-[#1E293B]">
                  <Checkbox
                    checked={verified}
                    onCheckedChange={(v) => setVerified(Boolean(v))}
                  />
                  <span>Verified by Songa leadership</span>
                </label>
                <label className="flex items-center gap-2.5 text-sm text-[#B91C1C]">
                  <Checkbox
                    checked={isMinor}
                    onCheckedChange={(v) => setIsMinor(Boolean(v))}
                  />
                  <span>Contributor is a minor (blocks public approval)</span>
                </label>
              </div>

              {safeguardingViolationReason && (
                <p className="rounded-[8px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-2.5 text-xs font-medium text-[#991B1B]">
                  {safeguardingViolationReason}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <SecondaryButton
                  type="button"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Testimonial"}
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
