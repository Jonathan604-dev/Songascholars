"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCheck, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { EmptyState } from "@/components/shared/States";
import { UserAvatar } from "@/components/shared/UserAvatar";
import { FormField } from "@/components/forms/FormField";
import { PasswordInput } from "@/components/auth/PasswordStrengthInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { auditService, notificationsService, usersService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { ALL_COUNTRIES } from "@/lib/utils/countries";
import { formatDateTime } from "@/lib/utils/formatters";
import { passwordSchema } from "@/lib/validations";
import { cn } from "@/lib/utils/cn";
import type { Notification, RoleKey } from "@/types";

const NOTIFICATION_CATEGORIES: ("All" | Notification["category"])[] = [
  "All",
  "Application",
  "Training",
  "Event",
  "System",
  "Message",
  "Finance",
];

export function SharedNotificationsPage({ role }: { role: RoleKey }) {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const [category, setCategory] = React.useState<"All" | Notification["category"]>("All");

  const items = React.useMemo(() => {
    return state.db.notifications
      .filter(
        (n) =>
          n.userId === user?.id &&
          (state.notificationPreferences[n.category] ?? true)
      )
      .filter((n) => category === "All" || n.category === category)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [state.db.notifications, state.notificationPreferences, user?.id, category]);

  const unreadCount = items.filter((n) => !n.read).length;

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Notifications">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {NOTIFICATION_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer",
                    category === cat
                      ? "border-[#14265B] bg-[#14265B] text-white"
                      : "border-[#E5E7EB] bg-white text-[#1E293B] hover:bg-[#E6EAF4]"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
            {user && unreadCount > 0 && (
              <SecondaryButton
                size="sm"
                onClick={() => {
                  void notificationsService.markAllRead(user.id);
                  toast.success("All notifications marked as read.");
                }}
              >
                <CheckCheck className="h-4 w-4" />
                <span>Mark all read ({unreadCount})</span>
              </SecondaryButton>
            )}
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="No notifications in this category"
              description="Updates from applications, sessions, and system events will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => (
                <Card
                  key={item.id}
                  className={cn(
                    "transition-colors",
                    !item.read && "border-l-4 border-l-[#EF863E] bg-[#FDEEE3]/25"
                  )}
                >
                  <CardContent className="flex flex-col justify-between gap-3 pt-5 sm:flex-row sm:items-center">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="orange">{item.category}</Badge>
                        {!item.read && <Badge variant="info">Unread</Badge>}
                        <span className="text-xs text-[#64748B]">
                          {formatDateTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="font-serif text-base font-bold text-[#14265B]">
                        {item.title}
                      </p>
                      <p className="text-sm text-[#1E293B]">{item.body}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.link && (
                        <SecondaryButton size="sm" asChild>
                          <Link href={item.link}>Open</Link>
                        </SecondaryButton>
                      )}
                      {!item.read && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void notificationsService.markRead(item.id)
                          }
                        >
                          Mark read
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

export function SharedProfilePage({ role }: { role: RoleKey }) {
  const router = useRouter();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [firstName, setFirstName] = React.useState(user?.firstName ?? "");
  const [lastName, setLastName] = React.useState(user?.lastName ?? "");
  const [phone, setPhone] = React.useState(user?.phone ?? "");
  const [country, setCountry] = React.useState(user?.country ?? "Rwanda");
  const [educationLevel, setEducationLevel] = React.useState(
    user?.educationLevel ?? ""
  );
  const [school, setSchool] = React.useState(user?.schoolOrInstitution ?? "");
  const [avatarPreview, setAvatarPreview] = React.useState(user?.avatarUrl ?? "");
  const [saving, setSaving] = React.useState(false);

  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a PNG or JPG image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!firstName.trim() || !lastName.trim()) {
      toast.error("First name and last name are required.");
      return;
    }
    setSaving(true);
    try {
      await usersService.updateProfile(user.id, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        country,
        educationLevel: educationLevel.trim(),
        schoolOrInstitution: school.trim(),
        avatarUrl: avatarPreview || undefined,
      });
      toast.success("Profile updated in this demo (header updated).");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChangeDemo = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Password is too weak.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    toast.success("Password change simulated in demo memory (not persisted).");
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="My Profile">
        <div className="mx-auto max-w-4xl space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  firstName={firstName || user?.firstName}
                  lastName={lastName || user?.lastName}
                  avatarUrl={avatarPreview || undefined}
                  size="lg"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>
                      {firstName} {lastName}
                    </CardTitle>
                    <Badge variant="outline">Fictional demo person</Badge>
                  </div>
                  <CardDescription>{user?.email}</CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleAvatarChange}
                  className="sr-only"
                />
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload avatar preview</span>
                </SecondaryButton>
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-first" label="First name" required>
                    <Input
                      id="prof-first"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </FormField>
                  <FormField id="prof-last" label="Last name" required>
                    <Input
                      id="prof-last"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-phone" label="Phone">
                    <Input
                      id="prof-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </FormField>
                  <FormField id="prof-country" label="Country">
                    <Select value={country} onValueChange={setCountry}>
                      <SelectTrigger id="prof-country">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ALL_COUNTRIES.map((c) => (
                          <SelectItem key={c.iso2} value={c.name}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-edu" label="Education level">
                    <Input
                      id="prof-edu"
                      value={educationLevel}
                      onChange={(e) => setEducationLevel(e.target.value)}
                      placeholder="e.g. Secondary, TVET, University"
                    />
                  </FormField>
                  <FormField id="prof-school" label="School / Institution">
                    <Input
                      id="prof-school"
                      value={school}
                      onChange={(e) => setSchool(e.target.value)}
                      placeholder="Institution name"
                    />
                  </FormField>
                </div>

                {user?.guardian && (
                  <div className="rounded-[10px] border border-[#EF863E] bg-[#FDEEE3]/60 p-4 text-xs text-[#14265B]">
                    <p className="font-bold">
                      Guardian Consent On File (Safeguarding)
                    </p>
                    <p className="mt-1">
                      Guardian: {user.guardian.guardianName} (
                      {user.guardian.relationship}) · {user.guardian.guardianPhone}
                    </p>
                  </div>
                )}

                <PrimaryButton type="submit" loading={saving}>
                  Save Profile Changes (Demo)
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Change Password (Demo)</CardTitle>
              <CardDescription>
                Simulates password rules without persisting credentials to
                storage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChangeDemo} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-np" label="New password">
                    <PasswordInput
                      id="prof-np"
                      showStrengthMeter
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </FormField>
                  <FormField id="prof-cp" label="Confirm password">
                    <PasswordInput
                      id="prof-cp"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </FormField>
                </div>
                <SecondaryButton type="submit" size="sm">
                  Simulate Password Update
                </SecondaryButton>
              </form>
            </CardContent>
          </Card>

          <Card className="border-[#B91C1C]/30">
            <CardHeader>
              <CardTitle className="text-[#B91C1C]">
                Account Deletion Request (Simulated)
              </CardTitle>
              <CardDescription>
                Requests deactivation of this demo account session.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeleteConfirmOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                <span>Request account deletion</span>
              </Button>
            </CardContent>
          </Card>
        </div>

        <ConfirmationDialog
          open={deleteConfirmOpen}
          onOpenChange={setDeleteConfirmOpen}
          variant="destructive"
          title="Simulate account deletion request?"
          description="In this demo, your session will be signed out and the request recorded in the audit log."
          confirmLabel="Confirm request"
          onConfirm={() => {
            if (user) {
              auditService.log({
                userId: user.id,
                action: "delete",
                module: "users",
                description: `Simulated account deletion request submitted for ${user.email}`,
                status: "success",
              });
            }
            state.setSession(null);
            toast.success("Account deletion request simulated in demo.");
            router.push("/login");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

export function SharedSettingsPage({ role }: { role: RoleKey }) {
  const state = useDemoStore();
  const categories = [
    "Application",
    "Training",
    "Event",
    "System",
    "Message",
    "Finance",
  ] as const;

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Settings">
        <div className="mx-auto max-w-3xl space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences (Demo)</CardTitle>
              <CardDescription>
                Choose which notification categories appear in your demo inbox.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {categories.map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3 last:border-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">
                      {cat} notifications
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Receive in-app simulated alerts for {cat.toLowerCase()} updates
                    </p>
                  </div>
                  <Switch
                    checked={state.notificationPreferences[cat]}
                    onCheckedChange={(v) => state.setNotificationPreference(cat, v)}
                    aria-label={`Toggle ${cat} notifications`}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Display Preferences</CardTitle>
              <CardDescription>
                Saved locally in browser preferences for your convenience.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#14265B]">
                    Compact data tables
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Use tighter vertical row padding across dashboard tables
                  </p>
                </div>
                <Switch
                  checked={state.compactTables}
                  onCheckedChange={state.setCompactTables}
                  aria-label="Toggle compact data tables"
                />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#14265B]">
                    Reduced motion preference
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Minimize non-essential transitions across dashboard panels
                  </p>
                </div>
                <Switch
                  checked={state.reducedMotionPreference}
                  onCheckedChange={state.setReducedMotionPreference}
                  aria-label="Toggle reduced motion preference"
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
