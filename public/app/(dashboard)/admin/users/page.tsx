"use client";

import * as React from "react";
import { MailCheck, Plus, ShieldAlert, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { adminService } from "@/lib/services";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { RoleKey, User } from "@/types";

const ADMIN_ASSIGNABLE_ROLES: RoleKey[] = [
  "applicant",
  "participant",
  "mentor",
  "coordinator",
  "manager",
  "content_editor",
  "finance",
  "admin",
];

export default function AdminUsersPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { users } = useDepartmentDb();

  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string[]>([]);

  const [viewUser, setViewUser] = React.useState<User | null>(null);
  const [editUser, setEditUser] = React.useState<User | null>(null);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [statusTarget, setStatusTarget] = React.useState<{
    user: User;
    nextStatus: "active" | "deactivated";
  } | null>(null);

  // Form states for Invite & Edit
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [country, setCountry] = React.useState("Rwanda");
  const [role, setRole] = React.useState<RoleKey>("coordinator");
  const [saving, setSaving] = React.useState(false);

  const openInvite = () => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setCountry("Rwanda");
    setRole("coordinator");
    setInviteOpen(true);
  };

  const openEdit = (u: User) => {
    if (u.role === "super_admin") {
      toast.error(
        "Super Administrator accounts cannot be edited by an Administrator."
      );
      return;
    }
    setEditUser(u);
    setFirstName(u.firstName);
    setLastName(u.lastName);
    setEmail(u.email);
    setPhone(u.phone ?? "");
    setCountry(u.country);
    setRole(u.role);
  };

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => (roleFilter.length > 0 ? roleFilter.includes(u.role) : true))
      .filter((u) =>
        statusFilter.length > 0 ? statusFilter.includes(u.status) : true
      )
      .filter((u) => {
        if (!q) return true;
        return (
          `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q)
        );
      });
  }, [query, roleFilter, statusFilter, users]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !editUser) return;
    setSaving(true);
    try {
      await adminService.updateUserProfileAndRole(
        {
          targetUserId: editUser.id,
          firstName,
          lastName,
          email,
          phone,
          country,
          role,
          assignedProgramIds: editUser.assignedProgramIds,
        },
        actor.id,
        actor.role
      );
      toast.success("User profile & role updated.");
      setEditUser(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update user.");
    } finally {
      setSaving(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !firstName.trim() || !lastName.trim() || !email.trim()) {
      toast.error("First name, last name, and email are required.");
      return;
    }
    setSaving(true);
    try {
      await adminService.inviteUser(
        {
          firstName,
          lastName,
          email,
          phone,
          country,
          role,
        },
        actor.id,
        actor.role
      );
      toast.success(
        "Account created. Ask the person to set a password with \"Forgot password\"."
      );
      setInviteOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to invite user.");
    } finally {
      setSaving(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!actor || !statusTarget) return;
    try {
      await adminService.toggleUserStatus(
        statusTarget.user.id,
        statusTarget.nextStatus,
        actor.id,
        actor.role
      );
      toast.success(
        `User ${statusTarget.nextStatus === "active" ? "activated" : "deactivated"}.`
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not change user status."
      );
    }
  };

  const handleResendVerification = async (u: User) => {
    if (!actor) return;
    try {
      await adminService.resendVerificationSimulated(u.id, actor.id);
      toast.success(`Verification sent again to ${u.email}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send it. Please try again.");
    }
  };

  const columns: ColumnDef<User>[] = [
    {
      id: "name",
      header: "User",
      accessorFn: (u) => `${u.firstName} ${u.lastName}`,
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">
            {row.original.firstName} {row.original.lastName}
          </p>
          <p className="text-xs text-[#64748B]">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: "role",
      header: "Role",
      cell: ({ row }) => (
        <Badge
          variant={row.original.role === "super_admin" ? "danger" : "info"}
        >
          {ROLES_CONFIG[row.original.role].label}
        </Badge>
      ),
    },
    {
      accessorKey: "country",
      header: "Country",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "createdAt",
      header: "Joined",
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const u = row.original;
        const isSuperAdmin = u.role === "super_admin";
        return (
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewUser(u)}
            >
              View
            </Button>
            {!isSuperAdmin && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openEdit(u)}
                >
                  Edit
                </Button>
                {u.status === "pending_verification" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleResendVerification(u)}
                    title="Simulate resend verification"
                  >
                    <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setStatusTarget({
                      user: u,
                      nextStatus:
                        u.status === "deactivated" ? "active" : "deactivated",
                    })
                  }
                  className={
                    u.status === "deactivated"
                      ? "text-[#15803D]"
                      : "text-[#B91C1C]"
                  }
                >
                  {u.status === "deactivated" ? (
                    <UserCheck className="h-3.5 w-3.5" />
                  ) : (
                    <UserX className="h-3.5 w-3.5" />
                  )}
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="User Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <ShieldAlert
                className="h-4 w-4 text-[#EF863E]"
                aria-hidden="true"
              />
              <span>
                Administrators can manage users and assign roles up to
                Administrator. Super Administrator accounts are protected.
              </span>
            </div>
            <PrimaryButton type="button" onClick={openInvite}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add staff
            </PrimaryButton>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search name, email, role..."
            />
            <FilterDropdown
              label="Role"
              options={(Object.keys(ROLES_CONFIG) as RoleKey[]).map((key) => ({
                value: key,
                label: ROLES_CONFIG[key].label,
              }))}
              selected={roleFilter}
              onChange={setRoleFilter}
            />
            <FilterDropdown
              label="Status"
              options={[
                { value: "active", label: "Active" },
                { value: "pending_verification", label: "Pending Verification" },
                { value: "deactivated", label: "Deactivated" },
              ]}
              selected={statusFilter}
              onChange={setStatusFilter}
            />
          </div>

          <DataTable enableSearch={false}
            data={filtered}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No matching users"
            emptyDescription="Clear filters or add a staff member."
          />

          <Dialog
            open={Boolean(viewUser)}
            onOpenChange={(next) => !next && setViewUser(null)}
          >
            <DialogContent className="max-w-md">
              {viewUser && (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      {viewUser.firstName} {viewUser.lastName}
                    </DialogTitle>
                    <DialogDescription>{viewUser.email}</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2 text-sm text-[#1E293B]">
                    <p>
                      <strong>Role:</strong> {ROLES_CONFIG[viewUser.role].label}
                    </p>
                    <p>
                      <strong>Status:</strong> {viewUser.status}
                    </p>
                    <p>
                      <strong>Country:</strong> {viewUser.country}
                    </p>
                    <p>
                      <strong>Phone:</strong> {viewUser.phone ?? "Not provided"}
                    </p>
                    <p>
                      <strong>Joined:</strong> {formatDate(viewUser.createdAt)}
                    </p>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>

          <Dialog
            open={Boolean(editUser)}
            onOpenChange={(next) => !next && setEditUser(null)}
          >
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Edit User & Role Assignment</DialogTitle>
                <DialogDescription>
                  Roles assignable here are capped at Administrator.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-u-fn" label="First Name" required>
                    <Input
                      id="adm-u-fn"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="adm-u-ln" label="Last Name" required>
                    <Input
                      id="adm-u-ln"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-u-em" label="Email" required>
                    <Input
                      id="adm-u-em"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="adm-u-ph" label="Phone">
                    <Input
                      id="adm-u-ph"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-u-cnt" label="Country" required>
                    <Input
                      id="adm-u-cnt"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="adm-u-role" label="Role" required>
                    <Select
                      value={role}
                      onValueChange={(v) => setRole(v as RoleKey)}
                    >
                      <SelectTrigger id="adm-u-role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ADMIN_ASSIGNABLE_ROLES.map((rk) => (
                          <SelectItem key={rk} value={rk}>
                            {ROLES_CONFIG[rk].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setEditUser(null)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Changes"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Add a staff member</DialogTitle>
                <DialogDescription>
                  Creates a local user in pending_verification state. No
                  email invitation is dispatched.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleInviteSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="inv-fn" label="First Name" required>
                    <Input
                      id="inv-fn"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="inv-ln" label="Last Name" required>
                    <Input
                      id="inv-ln"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <FormField id="inv-em" label="Email" required>
                  <Input
                    id="inv-em"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="inv-cnt" label="Country" required>
                    <Input
                      id="inv-cnt"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="inv-role" label="Assigned Role" required>
                    <Select
                      value={role}
                      onValueChange={(v) => setRole(v as RoleKey)}
                    >
                      <SelectTrigger id="inv-role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ADMIN_ASSIGNABLE_ROLES.map((rk) => (
                          <SelectItem key={rk} value={rk}>
                            {ROLES_CONFIG[rk].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setInviteOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Inviting..." : "Create account"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <ConfirmationDialog
            open={Boolean(statusTarget)}
            onOpenChange={(next) => !next && setStatusTarget(null)}
            title={
              statusTarget?.nextStatus === "active"
                ? "Activate User Account"
                : "Deactivate User Account"
            }
            description={`Confirm status change for ${statusTarget?.user.firstName} ${statusTarget?.user.lastName} (${statusTarget?.user.email}).`}
            confirmLabel={
              statusTarget?.nextStatus === "active" ? "Activate" : "Deactivate"
            }
            variant={
              statusTarget?.nextStatus === "deactivated"
                ? "destructive"
                : "default"
            }
            onConfirm={confirmToggleStatus}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
