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
import { ROLE_NAMES } from "@/lib/config/plain-words";
import { adminService } from "@/lib/services";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { RoleKey, User } from "@/types";

const ALL_ROLE_KEYS = Object.keys(ROLE_NAMES) as RoleKey[];
// Only a super admin can see super admins or make someone one.
const ADMIN_ROLE_KEYS = ALL_ROLE_KEYS.filter((k) => k !== "super_admin");

export function PeopleView({ role: viewer }: { role: Extract<RoleKey, "admin" | "super_admin"> }) {
  const roleKeys = viewer === "super_admin" ? ALL_ROLE_KEYS : ADMIN_ROLE_KEYS;
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { users } = useDepartmentDb();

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
  const [role, setRole] = React.useState<RoleKey>("mentor");
  const [saving, setSaving] = React.useState(false);

  const openInvite = () => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setCountry("Rwanda");
    setRole("mentor");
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
        viewer
      );
      toast.success("Saved.");
      setEditUser(null);
      setTypedSuperAdminConfirm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save. Please try again.");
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
      toast.error("Please write the first name, last name and email.");
      return;
    }
    setSaving(true);
    try {
      const added = await adminService.inviteUser(
        { firstName, lastName, email, phone, country, role },
        actor.id,
        viewer
      );
      toast.success(
        added.emailSent
          ? `Added. We sent ${added.firstName} an email to choose a password.`
          : `Added. Ask ${added.firstName} to open the sign-in page and press "Forgot password?".`
      );
      setInviteOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add this person. Please try again.");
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
        viewer
      );
      toast.success(
        statusTarget.nextStatus === "active" ? "The account is open again." : "The account is closed."
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save. Please try again."
      );
    }
  };

  const columns: ColumnDef<User>[] = [
    {
      id: "name",
      header: "Name",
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
          {ROLE_NAMES[row.original.role]}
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
      header: "Since",
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: "actions",
      header: "",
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
              Change
            </Button>
            {u.id === actor?.id ? (
              <Badge variant="neutral">You</Badge>
            ) : (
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
                <>
                  <UserCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Open again
                </>
              ) : (
                <>
                  <UserX className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Close account
                </>
              )}
            </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <DashboardRouteGuard allowedRole={viewer}>
      <DashboardShell role={viewer} pageTitle="People and accounts">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <ShieldAlert className="h-4 w-4 text-[#B91C1C]" />
              <span>
                {viewer === "super_admin"
                  ? "A super admin can do everything, so give that role only to people you trust. Songa must always keep at least one super admin."
                  : "An admin can see and change almost everything, so give that role only to people you trust. Only a super admin can add another super admin."}
              </span>
            </div>
            <PrimaryButton type="button" onClick={openInvite}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add a person
            </PrimaryButton>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search a name or email"
            />
            <FilterDropdown
              label="Role"
              options={roleKeys.map((rk) => ({
                value: rk,
                label: ROLE_NAMES[rk],
              }))}
              selected={roleFilter}
              onChange={setRoleFilter}
            />
            <FilterDropdown
              label="Status"
              options={[
                { value: "active", label: "Can sign in" },
                { value: "pending_verification", label: "Email not confirmed" },
                { value: "deactivated", label: "Closed" },
              ]}
              selected={statusFilter}
              onChange={setStatusFilter}
            />
          </div>

          <DataTable enableSearch={false}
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
                <DialogTitle>Change this person&apos;s account</DialogTitle>
                <DialogDescription>
                  The role decides what this person can see and do.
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
                <FormField id="sa-ph" label="Phone" hint="You can leave this empty.">
                  <Input
                    id="sa-ph"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </FormField>
                <FormField id="sa-role" label="Role" required>
                  <Select
                    value={role}
                    onValueChange={(v) => setRole(v as RoleKey)}
                  >
                    <SelectTrigger id="sa-role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roleKeys.map((rk) => (
                        <SelectItem key={rk} value={rk}>
                          {ROLE_NAMES[rk]}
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
                    {saving ? "Saving..." : "Save"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Add a person</DialogTitle>
                <DialogDescription>
                  They get an email with a link to choose their own password.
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
                <FormField id="sa-inv-ph" label="Phone" hint="You can leave this empty.">
                  <Input
                    id="sa-inv-ph"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </FormField>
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
                        {roleKeys.map((rk) => (
                          <SelectItem key={rk} value={rk}>
                            {ROLE_NAMES[rk]}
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
                    {saving ? "Adding..." : "Add"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <ConfirmationDialog
            open={typedSuperAdminConfirm}
            onOpenChange={setTypedSuperAdminConfirm}
            title="Change who is a super admin?"
            description={
              role === "super_admin"
                ? `${editUser?.firstName ?? ""} ${editUser?.lastName ?? ""} will be able to see and change everything.`
                : `${editUser?.firstName ?? ""} ${editUser?.lastName ?? ""} will no longer be a super admin.`
            }
            typedConfirmationText="YES"
            confirmLabel="Change the role"
            variant="destructive"
            onConfirm={executeEditSave}
          />

          <ConfirmationDialog
            open={Boolean(statusTarget)}
            onOpenChange={(next) => !next && setStatusTarget(null)}
            title={
              statusTarget?.nextStatus === "active"
                ? "Open this account again?"
                : "Close this account?"
            }
            description={
              statusTarget?.nextStatus === "active"
                ? `${statusTarget?.user.firstName} ${statusTarget?.user.lastName} will be able to sign in again.`
                : `${statusTarget?.user.firstName} ${statusTarget?.user.lastName} will be signed out and cannot sign in. Nothing is deleted, and you can open the account again later.`
            }
            confirmLabel={
              statusTarget?.nextStatus === "active" ? "Yes, open it" : "Yes, close it"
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
