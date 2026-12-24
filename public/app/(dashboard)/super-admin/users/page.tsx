"use client";

import * as React from "react";
import { Plus, ShieldAlert, UserCheck, UserX } from "lucide-react";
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
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { RoleKey, User } from "@/types";

const ALL_ROLE_KEYS = Object.keys(ROLES_CONFIG) as RoleKey[];

export default function SuperAdminUsersPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { users } = state.db;

  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string[]>([]);

  const [editUser, setEditUser] = React.useState<User | null>(null);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [typedSuperAdminConfirm, setTypedSuperAdminConfirm] =
    React.useState(false);
  const [statusTarget, setStatusTarget] = React.useState<{
    user: User;
    nextStatus: "active" | "deactivated";
  } | null>(null);

  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [country, setCountry] = React.useState("Rwanda");
  const [role, setRole] = React.useState<RoleKey>("admin");
  const [saving, setSaving] = React.useState(false);

  const openInvite = () => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setCountry("Rwanda");
    setRole("admin");
    setInviteOpen(true);
  };

  const openEdit = (u: User) => {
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
          u.email.toLowerCase().includes(q)
        );
      });
  }, [query, roleFilter, statusFilter, users]);

  const executeEditSave = async () => {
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
        "super_admin"
      );
      toast.success("User profile and role updated.");
      setEditUser(null);
      setTypedSuperAdminConfirm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update user.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    const touchesSuperAdmin =
      editUser.role === "super_admin" || role === "super_admin";
    if (touchesSuperAdmin && editUser.role !== role) {
      setTypedSuperAdminConfirm(true);
      return;
    }
    void executeEditSave();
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
        { firstName, lastName, email, phone, country, role },
        actor.id,
        "super_admin"
      );
      toast.success("Account created. Ask the person to set a password with \"Forgot password\".");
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
        "super_admin"
      );
      toast.success(
        `Account ${statusTarget.nextStatus === "active" ? "activated" : "deactivated"}.`
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Action blocked by protection rule."
      );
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
    { accessorKey: "country", header: "Country" },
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
        return (
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openEdit(u)}
            >
              Edit / Role
            </Button>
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
          </div>
        );
      },
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="All Users & Super Admins">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <ShieldAlert className="h-4 w-4 text-[#B91C1C]" />
              <span>
                Super Admin assignment requires typed confirmation. The last
                active Super Administrator cannot be deactivated or revoked.
              </span>
            </div>
            <PrimaryButton type="button" onClick={openInvite}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Create Staff Account
            </PrimaryButton>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search any user or email..."
            />
            <FilterDropdown
              label="Role"
              options={ALL_ROLE_KEYS.map((rk) => ({
                value: rk,
                label: ROLES_CONFIG[rk].label,
              }))}
              selected={roleFilter}
              onChange={setRoleFilter}
            />
            <FilterDropdown
              label="Status"
              options={[
                { value: "active", label: "Active" },
                { value: "pending_verification", label: "Pending" },
                { value: "deactivated", label: "Deactivated" },
              ]}
              selected={statusFilter}
              onChange={setStatusFilter}
            />
          </div>

          <DataTable
            data={filtered}
            columns={columns}
            compact={state.compactTables}
          />

          <Dialog
            open={Boolean(editUser)}
            onOpenChange={(next) => !next && setEditUser(null)}
          >
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Edit Account & Role Authority</DialogTitle>
                <DialogDescription>
                  All 9 Songa roles can be assigned or revoked here (subject to
                  typed confirmation for Super Admin).
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleEditFormSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sa-fn" label="First Name" required>
                    <Input
                      id="sa-fn"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="sa-ln" label="Last Name" required>
                    <Input
                      id="sa-ln"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sa-em" label="Email" required>
                    <Input
                      id="sa-em"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="sa-cnt" label="Country" required>
                    <Input
                      id="sa-cnt"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <FormField id="sa-role" label="Assigned Role" required>
                  <Select
                    value={role}
                    onValueChange={(v) => setRole(v as RoleKey)}
                  >
                    <SelectTrigger id="sa-role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ALL_ROLE_KEYS.map((rk) => (
                        <SelectItem key={rk} value={rk}>
                          {ROLES_CONFIG[rk].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setEditUser(null)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Apply Role & Profile"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Create Staff Account</DialogTitle>
                <DialogDescription>
                  Creates an account with any role. No email is sent, so ask the
                  person to set a password with &ldquo;Forgot password&rdquo;.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleInviteSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sa-inv-fn" label="First Name" required>
                    <Input
                      id="sa-inv-fn"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="sa-inv-ln" label="Last Name" required>
                    <Input
                      id="sa-inv-ln"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <FormField id="sa-inv-em" label="Email" required>
                  <Input
                    id="sa-inv-em"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sa-inv-cnt" label="Country" required>
                    <Input
                      id="sa-inv-cnt"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="sa-inv-role" label="Role" required>
                    <Select
                      value={role}
                      onValueChange={(v) => setRole(v as RoleKey)}
                    >
                      <SelectTrigger id="sa-inv-role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ALL_ROLE_KEYS.map((rk) => (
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
                    {saving ? "Creating..." : "Create Account"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <ConfirmationDialog
            open={typedSuperAdminConfirm}
            onOpenChange={setTypedSuperAdminConfirm}
            title="Confirm Super Administrator Role Change"
            description={`You are assigning or modifying Super Administrator privileges for ${editUser?.firstName ?? ""} ${editUser?.lastName ?? ""}.`}
            typedConfirmationText="CONFIRM SUPER ADMIN"
            confirmLabel="Confirm Role Change"
            variant="destructive"
            onConfirm={executeEditSave}
          />

          <ConfirmationDialog
            open={Boolean(statusTarget)}
            onOpenChange={(next) => !next && setStatusTarget(null)}
            title={
              statusTarget?.nextStatus === "active"
                ? "Activate Account"
                : "Deactivate Account"
            }
            description={`Confirm status update for ${statusTarget?.user.firstName} ${statusTarget?.user.lastName}.`}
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
