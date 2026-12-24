"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  LogOut,
  Moon,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { auditService, notificationsService, usersService } from "@/lib/services";
import {
  liveAuthApi,
  liveNotificationsApi,
  liveProfileApi,
} from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import {
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { siteConfig } from "@/lib/config/site.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { ALL_COUNTRIES } from "@/lib/utils/countries";
import { formatDateTime } from "@/lib/utils/formatters";
import { passwordSchema } from "@/lib/validations";
import { cn } from "@/lib/utils/cn";
import {
  applyThemeMode,
  getStoredThemeMode,
  type ThemeMode,
} from "@/lib/utils/theme";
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

function NotificationsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 p-4">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-14" />
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 pt-5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-5 w-72" />
              <Skeleton className="h-4 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SharedNotificationsPage({ role }: { role: RoleKey }) {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const [category, setCategory] = React.useState<"All" | Notification["category"]>("All");
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [markingId, setMarkingId] = React.useState<string | null>(null);

  const syncNotifications = React.useCallback(
    async (skipCache = false) => {
      if (!user?.id || siteConfig.demoMode) {
        setLoading(false);
        return;
      }
      if (skipCache) setRefreshing(true);
      try {
        const res = await liveNotificationsApi.list<{
          items?: Array<Record<string, unknown>>;
        }>(user.id, skipCache);
        const rows = Array.isArray(res?.items) ? res.items : [];
        const mapped: Notification[] = rows.map((n) => ({
          id: String(n.id),
          userId: String(n.user_id ?? n.userId ?? user.id),
          title: String(n.title ?? "Notification"),
          body: String(n.body ?? ""),
          category: (n.category as Notification["category"]) ?? "System",
          read: Boolean(n.read_at ?? n.read),
          link: n.link ? String(n.link) : undefined,
          createdAt: String(n.created_at ?? n.createdAt ?? new Date().toISOString()),
        }));
        useDemoStore.getState().updateDb((prev) => ({
          ...prev,
          notifications: mapped,
        }));
        setLastSyncedAt(new Date());
      } catch (err) {
        if (skipCache) {
          toast.error(
            err instanceof Error ? err.message : "Failed to refresh notifications."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  React.useEffect(() => {
    void syncNotifications(false);
  }, [syncNotifications]);

  React.useEffect(() => {
    const unsubNotif = subscribeLiveNotifications(() => {
      void syncNotifications(true);
    });
    const unsubCache = subscribeCacheInvalidation((payload) => {
      if (payload.entity === "notifications") {
        void syncNotifications(true);
      }
    });
    return () => {
      unsubNotif();
      unsubCache();
    };
  }, [syncNotifications]);

  const userNotifications = React.useMemo(() => {
    return state.db.notifications.filter(
      (n) =>
        n.userId === user?.id &&
        (state.notificationPreferences[n.category] ?? true)
    );
  }, [state.db.notifications, state.notificationPreferences, user?.id]);

  const items = React.useMemo(() => {
    return userNotifications
      .filter((n) => category === "All" || n.category === category)
      .filter((n) => (!unreadOnly ? true : !n.read))
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [userNotifications, category, unreadOnly]);

  const totalCount = userNotifications.length;
  const totalUnreadCount = userNotifications.filter((n) => !n.read).length;
  const totalReadCount = totalCount - totalUnreadCount;
  const unreadCount = items.filter((n) => !n.read).length;

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Notifications">
        {loading && totalCount === 0 ? (
          <NotificationsSkeleton />
        ) : (
          <div className="space-y-6">
            {user && totalUnreadCount > 0 && (
              <div className="flex justify-end">
                <PrimaryButton
                  size="sm"
                  loading={markingAll}
                  onClick={async () => {
                    setMarkingAll(true);
                    try {
                      if (!siteConfig.demoMode) {
                        await liveNotificationsApi.markAllRead();
                        await invalidateEntityCache("notifications");
                      }
                      await notificationsService.markAllRead(user.id);
                      toast.success("All notifications marked as read.");
                    } catch (err) {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Could not mark all notifications as read."
                      );
                    } finally {
                      setMarkingAll(false);
                    }
                  }}
                >
                  <CheckCheck className="h-4 w-4" />
                  <span>Mark all read ({totalUnreadCount})</span>
                </PrimaryButton>
              </div>
            )}

            {/* 3 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Notifications
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {totalCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      All active categories
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <Bell className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Unread
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {totalUnreadCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Requiring your attention
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <BellRing className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Read
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {totalReadCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Reviewed alerts
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Category & Unread Filters */}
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
              <button
                type="button"
                onClick={() => setUnreadOnly((prev) => !prev)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer",
                  unreadOnly
                    ? "border-[#EF863E] bg-[#EF863E] text-white"
                    : "border-[#E5E7EB] bg-white text-[#1E293B] hover:bg-[#FFF3EB]"
                )}
              >
                Unread only ({unreadCount})
              </button>
            </div>

            {items.length === 0 ? (
              <EmptyState
                title="No notifications in this view"
                description="Updates from applications, sessions, and system events will appear here in real time."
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
                            disabled={markingId === item.id}
                            onClick={async () => {
                              setMarkingId(item.id);
                              try {
                                if (!siteConfig.demoMode) {
                                  await liveNotificationsApi.markRead(item.id);
                                  await invalidateEntityCache("notifications");
                                }
                                await notificationsService.markRead(item.id);
                              } catch (err) {
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : "Could not mark notification as read."
                                );
                              } finally {
                                setMarkingId(null);
                              }
                            }}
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
        )}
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
  const [loadingProfile, setLoadingProfile] = React.useState(true);
  const [refreshingProfile, setRefreshingProfile] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [savingPassword, setSavingPassword] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const syncProfile = React.useCallback(
    async (manual = false) => {
      if (siteConfig.demoMode || !user?.id) {
        setLoadingProfile(false);
        return;
      }
      if (manual) setRefreshingProfile(true);
      try {
        const p = await liveProfileApi.getProfile();
        if (!p) return;
        setFirstName(p.first_name ?? "");
        setLastName(p.last_name ?? "");
        setPhone(p.phone ?? "");
        setCountry(p.country ?? "Rwanda");
        setEducationLevel(p.education_level ?? "");
        setSchool(p.school_or_institution ?? "");
        setLastSyncedAt(new Date());
        useDemoStore.getState().updateDb((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === p.id
              ? {
                  ...u,
                  firstName: p.first_name ?? u.firstName,
                  lastName: p.last_name ?? u.lastName,
                  phone: p.phone ?? "",
                  country: p.country ?? u.country,
                  educationLevel: p.education_level ?? "",
                  schoolOrInstitution: p.school_or_institution ?? "",
                }
              : u
          ),
        }));
      } catch (err) {
        if (manual) {
          toast.error(
            err instanceof Error ? err.message : "Could not refresh profile."
          );
        }
      } finally {
        setLoadingProfile(false);
        setRefreshingProfile(false);
      }
    },
    [user?.id]
  );

  // Hydrate real profile directly from Neon PostgreSQL on mount
  React.useEffect(() => {
    void syncProfile(false);
  }, [syncProfile]);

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
      if (!siteConfig.demoMode) {
        const updated = await liveProfileApi.updateProfile({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          country,
          educationLevel: educationLevel.trim(),
          schoolOrInstitution: school.trim(),
        });
        await invalidateEntityCache("programs");
        useDemoStore.getState().updateDb((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  firstName: updated.first_name ?? firstName.trim(),
                  lastName: updated.last_name ?? lastName.trim(),
                  phone: updated.phone ?? phone.trim(),
                  country: updated.country ?? country,
                  educationLevel: updated.education_level ?? educationLevel.trim(),
                  schoolOrInstitution:
                    updated.school_or_institution ?? school.trim(),
                  avatarUrl: avatarPreview || u.avatarUrl,
                }
              : u
          ),
        }));
        toast.success("Profile saved.");
      } else {
        await usersService.updateProfile(user.id, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          country,
          educationLevel: educationLevel.trim(),
          schoolOrInstitution: school.trim(),
          avatarUrl: avatarPreview || undefined,
        });
        toast.success("Profile updated.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save profile changes."
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Please enter your current password.");
      return;
    }
    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Password is too weak.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      await liveProfileApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update password."
      );
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="My Profile">
        {loadingProfile && !firstName ? (
          <div className="mx-auto max-w-4xl space-y-6">
            <Card>
              <CardContent className="space-y-4 pt-6">
                <Skeleton className="h-14 w-64" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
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
                    <Badge variant="outline">
                      {ROLES_CONFIG[role]?.shortLabel ?? role}
                    </Badge>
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
                  <span>Upload photo</span>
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
                  Save Profile Changes
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>
                Update your account password.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <FormField id="prof-cp-cur" label="Current password" required>
                  <PasswordInput
                    id="prof-cp-cur"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-np" label="New password" required>
                    <PasswordInput
                      id="prof-np"
                      showStrengthMeter
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </FormField>
                  <FormField id="prof-cp" label="Confirm password" required>
                    <PasswordInput
                      id="prof-cp"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </FormField>
                </div>
                <PrimaryButton type="submit" size="sm" loading={savingPassword}>
                  Update Password
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <Card className="border-[#B91C1C]/30">
            <CardHeader>
              <CardTitle className="text-[#B91C1C]">
                Account Deactivation Request
              </CardTitle>
              <CardDescription>
                Ask an administrator to deactivate your account. It stays active until
                they do.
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
                <span>Request account deactivation</span>
              </Button>
            </CardContent>
          </Card>
        </div>
        )}

        <ConfirmationDialog
          open={deleteConfirmOpen}
          onOpenChange={setDeleteConfirmOpen}
          variant="destructive"
          title="Ask to deactivate your account?"
          description="Your request will be sent to the administrators and you will be signed out. You will not be able to sign in once they deactivate your account."
          confirmLabel="Confirm request"
          onConfirm={async () => {
            if (!siteConfig.demoMode) {
              // If this fails the dialog shows the error and nobody is signed out
              await liveProfileApi.requestDeactivation();
              try {
                await liveAuthApi.logout();
              } catch {
                // Proceed to local sign-out
              }
            } else if (user) {
              auditService.log({
                userId: user.id,
                action: "delete",
                module: "users",
                description: `Account deactivation request submitted for ${user.email}`,
                status: "success",
              });
            }
            state.setSession(null);
            toast.success("Your request was sent to the administrators.");
            router.push("/login");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

export function SharedSettingsPage({ role }: { role: RoleKey }) {
  const router = useRouter();
  const state = useDemoStore();
  const categories = [
    "Application",
    "Training",
    "Event",
    "System",
    "Message",
    "Finance",
  ] as const;

  const [loading, setLoading] = React.useState(!siteConfig.demoMode);
  const [refreshing, setRefreshing] = React.useState(false);
  const [savingKey, setSavingKey] = React.useState<string | null>(null);
  const [emailDigestEnabled, setEmailDigestEnabled] = React.useState(true);
  const [themeMode, setThemeMode] = React.useState<ThemeMode>(() =>
    getStoredThemeMode()
  );
  const [updatedAt, setUpdatedAt] = React.useState<string | null>(null);
  const [accountInfo, setAccountInfo] = React.useState<{
    email: string;
    role: string;
    status: string;
    lastLoginAt: string | null;
    assignedPrograms: { id: string; name: string }[];
  } | null>(null);
  const [logoutAllConfirmOpen, setLogoutAllConfirmOpen] = React.useState(false);

  const syncSettings = React.useCallback(async (manual = false) => {
    if (siteConfig.demoMode) {
      setLoading(false);
      return;
    }
    if (manual) setRefreshing(true);
    try {
      const res = await liveProfileApi.getSettings();
      if (!res) return;
      const prefs = res.preferences;
      for (const cat of categories) {
        if (typeof prefs.notificationPreferences[cat] === "boolean") {
          state.setNotificationPreference(cat, prefs.notificationPreferences[cat]);
        }
      }
      state.setCompactTables(prefs.compactTables);
      state.setReducedMotionPreference(prefs.reducedMotion);
      setEmailDigestEnabled(prefs.emailDigestEnabled);
      const nextTheme: ThemeMode = prefs.themeMode === "dark" ? "dark" : "light";
      setThemeMode(nextTheme);
      applyThemeMode(nextTheme);
      setUpdatedAt(prefs.updatedAt);
      setAccountInfo(res.account ?? null);
    } catch (err) {
      if (manual) {
        toast.error(
          err instanceof Error ? err.message : "Could not refresh settings."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hydrate real settings and active sessions from Neon PostgreSQL
  React.useEffect(() => {
    void syncSettings(false);
  }, [syncSettings]);

  const persistSetting = async (
    key: string,
    patch: Parameters<typeof liveProfileApi.updateSettings>[0],
    label: string
  ) => {
    if (siteConfig.demoMode) return;
    setSavingKey(key);
    try {
      const saved = await liveProfileApi.updateSettings(patch);
      setUpdatedAt(saved.updatedAt);
      toast.success(`${label} saved.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save this setting."
      );
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Settings">
        {loading ? (
          <div className="mx-auto max-w-3xl space-y-6" aria-busy="true">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Card key={idx}>
                <CardHeader className="space-y-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-3.5 w-72" />
                </CardHeader>
                <CardContent className="space-y-4">
                  {Array.from({ length: 3 }).map((__, r) => (
                    <div key={r} className="flex items-center justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="h-3 w-64" />
                      </div>
                      <Skeleton className="h-6 w-11 rounded-full" />
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            {/* Notification Preferences */}
            <Card className="border-t-4 border-t-[#EF863E]">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Notification Preferences</CardTitle>
                    <CardDescription>
                      Choose which real-time notification categories appear in your
                      inbox. Changes are saved straight away.
                    </CardDescription>
                  </div>
                  {updatedAt && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                      <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                      Saved {formatDateTime(updatedAt)}
                    </span>
                  )}
                </div>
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
                        Receive real-time in-app alerts for {cat.toLowerCase()} updates
                      </p>
                    </div>
                    <Switch
                      disabled={savingKey === `notif-${cat}`}
                      checked={state.notificationPreferences[cat]}
                      onCheckedChange={(v) => {
                        state.setNotificationPreference(cat, v);
                        void persistSetting(
                          `notif-${cat}`,
                          { notificationPreferences: { [cat]: v } },
                          `${cat} notifications`
                        );
                      }}
                      aria-label={`Toggle ${cat} notifications`}
                    />
                  </div>
                ))}

                <div className="flex items-center justify-between gap-4 border-t border-[#E5E7EB] pt-3">
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">
                      Email summary digest
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Receive periodic email summaries for unread portal updates
                    </p>
                  </div>
                  <Switch
                    disabled={savingKey === "emailDigest"}
                    checked={emailDigestEnabled}
                    onCheckedChange={(v) => {
                      setEmailDigestEnabled(v);
                      void persistSetting(
                        "emailDigest",
                        { emailDigestEnabled: v },
                        "Email summary digest"
                      );
                    }}
                    aria-label="Toggle email summary digest"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Display Preferences */}
            <Card>
              <CardHeader>
                <CardTitle>Display Preferences</CardTitle>
                <CardDescription>
                  Customize how dashboard tables and transitions appear across your
                  account.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">
                      Appearance Mode
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Switch between Light Mode and Dark Mode across the platform
                    </p>
                  </div>
                  <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] p-0.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingKey === "themeMode"}
                      variant={themeMode === "light" ? "primaryDark" : "ghost"}
                      onClick={() => {
                        setThemeMode("light");
                        applyThemeMode("light");
                        void persistSetting(
                          "themeMode",
                          { themeMode: "light" },
                          "Light Mode"
                        );
                      }}
                      className="gap-1.5 text-xs"
                    >
                      <Sun className="h-3.5 w-3.5" />
                      <span>Light</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingKey === "themeMode"}
                      variant={themeMode === "dark" ? "primaryDark" : "ghost"}
                      onClick={() => {
                        setThemeMode("dark");
                        applyThemeMode("dark");
                        void persistSetting(
                          "themeMode",
                          { themeMode: "dark" },
                          "Dark Mode"
                        );
                      }}
                      className="gap-1.5 text-xs"
                    >
                      <Moon className="h-3.5 w-3.5" />
                      <span>Dark</span>
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3">
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">
                      Compact data tables
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Use tighter vertical row padding across dashboard tables
                    </p>
                  </div>
                  <Switch
                    disabled={savingKey === "compactTables"}
                    checked={state.compactTables}
                    onCheckedChange={(v) => {
                      state.setCompactTables(v);
                      void persistSetting(
                        "compactTables",
                        { compactTables: v },
                        "Compact data tables"
                      );
                    }}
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
                    disabled={savingKey === "reducedMotion"}
                    checked={state.reducedMotionPreference}
                    onCheckedChange={(v) => {
                      state.setReducedMotionPreference(v);
                      void persistSetting(
                        "reducedMotion",
                        { reducedMotion: v },
                        "Reduced motion preference"
                      );
                    }}
                    aria-label="Toggle reduced motion preference"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Account Scope & Sign Out */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-[#EF863E]" />
                    <span>Account Security</span>
                  </CardTitle>
                  <CardDescription>
                    Signed in as{" "}
                    <strong className="text-[#14265B]">
                      {accountInfo?.email || "your account"}
                    </strong>
                    .
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setLogoutAllConfirmOpen(true)}
                  className="gap-1.5"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out All Devices</span>
                </Button>
              </CardHeader>
              {accountInfo?.assignedPrograms &&
                accountInfo.assignedPrograms.length > 0 && (
                  <CardContent>
                    <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                      <span className="font-bold text-[#14265B]">
                        Assigned Program Scope:
                      </span>
                      {accountInfo.assignedPrograms.map((p) => (
                        <Badge key={p.id} variant="orange">
                          {p.name}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                )}
            </Card>
          </div>
        )}

        <ConfirmationDialog
          open={logoutAllConfirmOpen}
          onOpenChange={setLogoutAllConfirmOpen}
          variant="destructive"
          title="Sign out from all devices?"
          description="This signs you out on every phone and computer, including this one."
          confirmLabel="Sign out everywhere"
          onConfirm={async () => {
            try {
              await liveAuthApi.logoutAll();
            } catch {
              // Ensure local session clears even if token already expired
            }
            state.setSession(null);
            toast.success("Signed out from all active devices.");
            router.push("/login");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
