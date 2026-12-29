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
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { StudentAppSettings } from "@/features/student/StudentAppSettings";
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
import { useNotifications } from "@/features/notifications/useNotifications";
import { usersService } from "@/lib/services";
import {
  liveAuthApi,
  liveProfileApi,
} from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { siteConfig } from "@/lib/config/site.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { ALL_COUNTRIES } from "@/lib/utils/countries";
import { formatDateTime, formatPersonName } from "@/lib/utils/formatters";
import { passwordSchema } from "@/lib/validations";
import { cn } from "@/lib/utils/cn";
import {
  applyThemeMode,
  getStoredThemeMode,
  type ThemeMode,
} from "@/lib/utils/theme";
import type { RoleKey } from "@/types";
import { runSoon } from "@/lib/utils/run-soon";
import { useLanguage } from "@/lib/i18n/useLanguage";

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
  const { t } = useLanguage();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const {
    items: userNotifications,
    loading,
    failed,
    markRead,
    markAllRead,
  } = useNotifications();
  const [category, setCategory] = React.useState<string>("All");
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [markingAll, setMarkingAll] = React.useState(false);
  const filters = ["All", ...new Set(userNotifications.map((n) => String(n.category)))];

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
      <DashboardShell role={role} pageTitle={t("Notifications")}>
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
                      await markAllRead();
                    } finally {
                      setMarkingAll(false);
                    }
                  }}
                >
                  <CheckCheck className="h-4 w-4" />
                  <span>{t("Mark all read (")}{totalUnreadCount})</span>
                </PrimaryButton>
              </div>
            )}

            {/* 3 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      {t("All")}
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {totalCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {t("Notifications you received")}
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
                      {t("Unread")}
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {totalUnreadCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {t("New for you")}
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
                      {t("Read")}
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {totalReadCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {t("Already opened")}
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
                {filters.map((cat) => (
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
                    {t(cat)}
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
                {t("Unread only (")}{unreadCount})
              </button>
            </div>

            {items.length === 0 ? (
              <EmptyState
                title={failed ? t("Could not load your notifications") : t("Nothing here yet")}
                description={
                  failed
                    ? t("Check your internet connection. We will try again when it comes back.")
                    : t("News about your applications, classes and messages will show here.")
                }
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
                          <Badge variant="orange">{t(item.category)}</Badge>
                          {!item.read && <Badge variant="info">{t("Unread")}</Badge>}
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
                            <Link href={item.link} onClick={() => void markRead(item.id)}>
                              {t("Open")}
                            </Link>
                          </SecondaryButton>
                        )}
                        {!item.read && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void markRead(item.id)}
                          >
                            {t("Mark read")}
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

/** Makes a small square picture so it can be saved with the account. */
async function toProfilePhoto(file: File): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("Please choose a PNG or JPG photo.");
  });
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot prepare the photo.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 256, 256);
  ctx.drawImage(
    picture,
    (picture.width - side) / 2,
    (picture.height - side) / 2,
    side,
    side,
    0,
    0,
    256,
    256
  );
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function SharedProfilePage({ role }: { role: RoleKey }) {
  const { t } = useLanguage();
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
  const [savingPhoto, setSavingPhoto] = React.useState(false);
  const [deletionRequestedAt, setDeletionRequestedAt] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [loadingProfile, setLoadingProfile] = React.useState(true);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [savingPassword, setSavingPassword] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const syncProfile = React.useCallback(
    async () => {
      if (siteConfig.demoMode || !user?.id) {
        setLoadingProfile(false);
        return;
      }
      try {
        const p = await liveProfileApi.getProfile();
        if (!p) return;
        setFirstName(p.first_name ?? "");
        setLastName(p.last_name ?? "");
        setPhone(p.phone ?? "");
        setCountry(p.country ?? "Rwanda");
        setEducationLevel(p.education_level ?? "");
        setSchool(p.school_or_institution ?? "");
        setAvatarPreview(p.avatar_url ?? "");
        setDeletionRequestedAt(p.deletion_requested_at ?? null);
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
                  avatarUrl: p.avatar_url ?? undefined,
                }
              : u
          ),
        }));
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t("Could not load your profile.")
        );
      } finally {
        setLoadingProfile(false);
      }
    },
    [t, user?.id]
  );

  // Hydrate real profile directly from Neon PostgreSQL on mount
  React.useEffect(() => runSoon(() => {
    void syncProfile();
  }), [syncProfile]);

  const savePhoto = async (photo: string) => {
    if (!user) return;
    if (!siteConfig.demoMode) {
      await liveProfileApi.updateProfile({ avatarUrl: photo });
    }
    setAvatarPreview(photo);
    useDemoStore.getState().updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === user.id ? { ...u, avatarUrl: photo || undefined } : u
      ),
    }));
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setSavingPhoto(true);
    try {
      await savePhoto(await toProfilePhoto(file));
      toast.success(t("Photo saved."));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not save your photo."));
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setSavingPhoto(true);
    try {
      await savePhoto("");
      toast.success(t("Photo removed."));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not remove your photo."));
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!firstName.trim() || !lastName.trim()) {
      toast.error(t("First name and last name are required."));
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
                }
              : u
          ),
        }));
        toast.success(t("Profile saved."));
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
        toast.success(t("Profile updated."));
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("Could not save profile changes.")
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error(t("Please enter your current password."));
      return;
    }
    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? t("Password is too weak."));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("Passwords do not match."));
      return;
    }
    setSavingPassword(true);
    try {
      await liveProfileApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success(t("Password updated."));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("Could not update password.")
      );
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle={t("My Profile")}>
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
                      {formatPersonName(firstName, lastName)}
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
                  accept="image/png,image/jpeg,image/webp"
                  aria-label={t("Choose a profile photo")}
                  onChange={(e) => void handleAvatarChange(e)}
                  className="sr-only"
                />
                <SecondaryButton
                  type="button"
                  size="sm"
                  loading={savingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  <span>{avatarPreview ? t("Change photo") : t("Upload photo")}</span>
                </SecondaryButton>
                {avatarPreview && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingPhoto}
                    onClick={() => void handleRemovePhoto()}
                  >
                    {t("Remove")}
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-first" label={t("First name")} required>
                    <Input
                      id="prof-first"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </FormField>
                  <FormField id="prof-last" label={t("Last name")} required>
                    <Input
                      id="prof-last"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-phone" label={t("Phone")}>
                    <Input
                      id="prof-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </FormField>
                  <FormField id="prof-country" label={t("Country")}>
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
                  <FormField id="prof-edu" label={t("Education level")}>
                    <Input
                      id="prof-edu"
                      value={educationLevel}
                      onChange={(e) => setEducationLevel(e.target.value)}
                      placeholder={t("e.g. Secondary, TVET, University")}
                    />
                  </FormField>
                  <FormField id="prof-school" label={t("School / Institution")}>
                    <Input
                      id="prof-school"
                      value={school}
                      onChange={(e) => setSchool(e.target.value)}
                      placeholder={t("Institution name")}
                    />
                  </FormField>
                </div>

                {user?.guardian && (
                  <div className="rounded-[10px] border border-[#EF863E] bg-[#FDEEE3]/60 p-4 text-xs text-[#14265B]">
                    <p className="font-bold">
                      {t("Guardian Consent On File (Safeguarding)")}
                    </p>
                    <p className="mt-1">
                      {t("Guardian:")}{" "}{user.guardian.guardianName} (
                      {user.guardian.relationship}) · {user.guardian.guardianPhone}
                    </p>
                  </div>
                )}

                <PrimaryButton type="submit" loading={saving}>
                  {t("Save Profile Changes")}
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("Change Password")}</CardTitle>
              <CardDescription>
                {t("Update your account password.")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <FormField id="prof-cp-cur" label={t("Current password")} required>
                  <PasswordInput
                    id="prof-cp-cur"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder={t("Enter current password")}
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="prof-np" label={t("New password")} required>
                    <PasswordInput
                      id="prof-np"
                      showStrengthMeter
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </FormField>
                  <FormField id="prof-cp" label={t("Confirm password")} required>
                    <PasswordInput
                      id="prof-cp"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </FormField>
                </div>
                <PrimaryButton type="submit" size="sm" loading={savingPassword}>
                  {t("Update Password")}
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          {/* A super admin has nobody above them to ask. Another super admin closes the account. */}
          {role !== "super_admin" && (
          <Card className="border-[#B91C1C]/30">
            <CardHeader>
              <CardTitle className="text-[#B91C1C]">
                {t("Delete My Account")}
              </CardTitle>
              <CardDescription>
                {deletionRequestedAt
                  ? t("You asked for this on {0}. An administrator will contact you by email.", formatDateTime(deletionRequestedAt))
                  : t("Ask an administrator to delete your account. You can keep using it until they do.")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={Boolean(deletionRequestedAt)}
                onClick={() => setDeleteConfirmOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                <span>{deletionRequestedAt ? t("Request sent") : t("Ask to delete my account")}</span>
              </Button>
            </CardContent>
          </Card>
          )}
        </div>
        )}

        <ConfirmationDialog
          open={deleteConfirmOpen}
          onOpenChange={setDeleteConfirmOpen}
          variant="destructive"
          title={t("Ask to delete your account?")}
          description={t("An administrator will get your request. Your account, courses and certificates stay until they delete them.")}
          confirmLabel={t("Send request")}
          onConfirm={async () => {
            try {
              const res = await liveProfileApi.requestDeletion();
              setDeletionRequestedAt(res.requestedAt);
              setDeleteConfirmOpen(false);
              toast.success(t("Your request was sent to the administrators."));
            } catch (err) {
              toast.error(
                err instanceof Error ? err.message : t("Could not send your request.")
              );
            }
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

const NOTIFICATION_CATEGORIES = [
  "Application",
  "Training",
  "Event",
  "System",
  "Message",
  "Finance",
] as const;

const CATEGORY_TEXT: Record<(typeof NOTIFICATION_CATEGORIES)[number], [string, string]> = {
  Application: ["Applications", "News about applications you sent or look after"],
  Training: ["Classes and lessons", "New lessons, quizzes, assignments and live classes"],
  Event: ["Events", "News about events"],
  System: ["Account", "News about your account and this website"],
  Message: ["Messages", "When someone sends you a message"],
  Finance: ["Finance", "News about payments and budgets"],
};

export function SharedSettingsPage({ role }: { role: RoleKey }) {
  const { t } = useLanguage();
  const router = useRouter();
  const state = useDemoStore();
  // Learners never get finance notifications.
  const categories = NOTIFICATION_CATEGORIES.filter(
    (cat) => cat !== "Finance" || role !== "applicant"
  );

  const [loading, setLoading] = React.useState(!siteConfig.demoMode);
  const [savingKey, setSavingKey] = React.useState<string | null>(null);
  const [emailsOn, setEmailsOn] = React.useState(true);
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

  const syncSettings = React.useCallback(async () => {
    if (siteConfig.demoMode) {
      setLoading(false);
      return;
    }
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
      const nextTheme: ThemeMode = prefs.themeMode === "dark" ? "dark" : "light";
      setThemeMode(nextTheme);
      applyThemeMode(nextTheme);
      setEmailsOn(prefs.emailDigestEnabled !== false);
      setUpdatedAt(prefs.updatedAt);
      setAccountInfo(res.account ?? null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("Could not load your settings.")
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hydrate real settings and active sessions from Neon PostgreSQL
  React.useEffect(() => runSoon(() => {
    void syncSettings();
  }), [syncSettings]);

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
      toast.success(t("{0} saved.", label));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("Could not save the setting.")
      );
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle={t("Settings")}>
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
                    <CardTitle>{t("Notifications")}</CardTitle>
                    <CardDescription>
                      {t("Choose what you want to hear about. Changes save by themselves.")}
                    </CardDescription>
                  </div>
                  {updatedAt && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                      <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                      {t("Saved")}{" "}{formatDateTime(updatedAt)}
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3">
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">{t("Emails")}</p>
                    <p className="text-xs text-[#64748B]">
                      {t("Also send important news to my email, such as results, marks and certificates")}
                    </p>
                  </div>
                  <Switch
                    disabled={savingKey === "emails"}
                    checked={emailsOn}
                    onCheckedChange={(v) => {
                      setEmailsOn(v);
                      void persistSetting("emails", { emailDigestEnabled: v }, "Emails");
                    }}
                    aria-label={t("Emails")}
                  />
                </div>
                {categories.map((cat) => (
                  <div
                    key={cat}
                    className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3 last:border-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#14265B]">
                        {t(CATEGORY_TEXT[cat][0])}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {t(CATEGORY_TEXT[cat][1])}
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
                          CATEGORY_TEXT[cat][0]
                        );
                      }}
                      aria-label={t(CATEGORY_TEXT[cat][0])}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>

            {role === "applicant" && <StudentAppSettings />}

            {/* Display Preferences */}
            <Card>
              <CardHeader>
                <CardTitle>{t("Display")}</CardTitle>
                <CardDescription>{t("Choose how the website looks for you.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">
                      {t("Light or dark")}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {t("Dark is easier on the eyes at night")}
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
                      <span>{t("Light")}</span>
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
                      <span>{t("Dark")}</span>
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3">
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">
                      {t("Smaller tables")}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {t("Show more rows on the screen")}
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
                        "Smaller tables"
                      );
                    }}
                    aria-label={t("Smaller tables")}
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[#14265B]">
                      {t("Less movement")}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {t("Turn off most animations")}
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
                        "Less movement"
                      );
                    }}
                    aria-label={t("Less movement")}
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
                    <span>{t("Account Security")}</span>
                  </CardTitle>
                  <CardDescription>
                    {t("Signed in as")}{" "}
                    <strong className="text-[#14265B]">
                      {accountInfo?.email || t("your account")}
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
                  <span>{t("Sign Out All Devices")}</span>
                </Button>
              </CardHeader>
              {accountInfo?.assignedPrograms &&
                accountInfo.assignedPrograms.length > 0 && (
                  <CardContent>
                    <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                      <span className="font-bold text-[#14265B]">
                        {t("Assigned Program Scope:")}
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
          title={t("Sign out from all devices?")}
          description={t("This signs you out on every device and takes you back to the sign-in page.")}
          confirmLabel={t("Sign out everywhere")}
          onConfirm={async () => {
            try {
              await liveAuthApi.logoutAll();
            } catch {
              // Ensure local session clears even if token already expired
            }
            state.setSession(null);
            toast.success(t("Signed out from all active devices."));
            router.push("/login");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
