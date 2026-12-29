"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Database,
  FileCheck,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  Headphones,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Images,
  Inbox,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Newspaper,
  PieChart,
  Plus,
  Quote,
  Receipt,
  Route,
  ScrollText,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Sliders,
  Star,
  Target,
  TrendingUp,
  User as UserIcon,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { StaffLoadNotice } from "./StaffLoadNotice";
import { DepartmentBar } from "@/features/departments/DepartmentBar";
import { MyDepartmentNotice } from "@/features/departments/DepartmentNotices";
import { departmentsOf } from "@/features/departments/department-scope";
import { LearnerBottomNav } from "@/components/layout/LearnerBottomNav";
import { Logo } from "@/components/shared/Logo";
import { NotificationDropdown } from "@/components/shared/NotificationDropdown";
import { UserAvatar } from "@/components/shared/UserAvatar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useNotifications } from "@/features/notifications/useNotifications";
import { rememberHasCourse, useHasCourse } from "@/features/student/student-status";
import { brandConfig } from "@/lib/config/brand.config";
import { siteConfig } from "@/lib/config/site.config";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getCoordinatorPortalBaseRoute,
  ROLES_CONFIG,
} from "@/lib/config/roles.config";
import { isSignedOutOnServer, setOnUnauthorizedHandler } from "@/lib/api/client";
import { liveAuthApi, liveCoordinatorApi, liveLearningApi } from "@/lib/api/live-services";
import { OfflineSupport } from "@/features/student/OfflineSupport";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { clearPrivateIndexedDbCache } from "@/lib/cache/idb-cache";
import { createEmptyLiveDatabase } from "@/lib/types/live-database";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatPersonName } from "@/lib/utils/formatters";
import type { RoleKey } from "@/types";

const ICON_MAP: Record<string, LucideIcon> = {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Database,
  FileCheck,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  Headphones,
  HelpCircle,
  Home,
  Image: ImageIcon,
  Images,
  Inbox,
  Layers,
  LayoutDashboard,
  ListChecks,
  Mail,
  Megaphone,
  MessageSquare,
  Newspaper,
  PieChart,
  Quote,
  Receipt,
  Route,
  ScrollText,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Sliders,
  Star,
  Plus,
  Target,
  TrendingUp,
  User: UserIcon,
  UserCheck,
  UserCog,
  Users,
  Wallet,
};

export interface DashboardSidebarProps {
  role: RoleKey;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onLogout?: () => void;
  onNavigate?: () => void;
}

export function DashboardSidebar({
  role,
  collapsed = false,
  onToggleCollapse,
  onLogout,
  onNavigate,
}: DashboardSidebarProps) {
  const pathname = usePathname() || "/";
  const state = useDemoStore();
  const activeUser = getActiveDemoUser(state);
  const roleDef = ROLES_CONFIG[role];
  const { t: translated } = useLanguage();
  // Only the student pages have a second language
  const t = role === "applicant" ? translated : (text: string) => text;

  const portalProgram = React.useMemo(() => {
    if (role !== "coordinator") return null;
    const assignedIds = activeUser?.assignedProgramIds ?? [];
    if (assignedIds.length > 0) {
      const match = state.db.programs.find((p) => assignedIds.includes(p.id));
      if (match) return match;
    }
    const email = (activeUser?.email ?? "").toLowerCase();
    if (email.includes("girls")) {
      return { name: "Songa Girls Initiative", shortName: "Girls' Initiative", slug: "girls-initiative" };
    }
    if (email.includes("leadership")) {
      return { name: "Songa Leadership Academy", shortName: "Leadership Academy", slug: "leadership-academy" };
    }
    return null;
  }, [role, activeUser?.assignedProgramIds, activeUser?.email, state.db.programs]);

  const effectiveBaseRoute = React.useMemo(() => {
    if (role !== "coordinator") return roleDef.baseRoute;
    return getCoordinatorPortalBaseRoute(activeUser, state.db.programs);
  }, [role, roleDef.baseRoute, activeUser, state.db.programs]);

  const hasCourse =
    useHasCourse(activeUser?.id) || activeUser?.role === "participant";
  const navItems = React.useMemo(() => {
    if (role === "applicant" && !hasCourse) {
      return roleDef.navItems.filter((item) => !item.needsCourse);
    }
    if (role !== "coordinator" || effectiveBaseRoute === "/coordinator") {
      return roleDef.navItems;
    }
    const rewriteHref = (href: string) =>
      href.replace(/^\/coordinator/, effectiveBaseRoute);
    return roleDef.navItems.map((item) => ({
      ...item,
      href: rewriteHref(item.href),
      ...(item.children
        ? {
            children: item.children.map((ch) => ({
              ...ch,
              href: rewriteHref(ch.href),
            })),
          }
        : {}),
    }));
  }, [role, roleDef.navItems, effectiveBaseRoute, hasCourse]);

  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({
    "Course Management": true,
  });
  const groupedSections = React.useMemo(() => {
    const groups: { section: string; items: typeof navItems }[] = [];
    navItems.forEach((item) => {
      const sectionName = item.section ?? "Menu";
      const existing = groups.find((g) => g.section === sectionName);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ section: sectionName, items: [item] });
      }
    });
    return groups;
  }, [navItems]);

  const isStudentPortal = role === "applicant";
  const router = useRouter();

  const handlePrefetchNav = React.useCallback(
    (href: string) => {
      router.prefetch(href);
      const uid = activeUser?.id;
      if (!uid) return;
      if (role === "applicant") {
        void liveLearningApi.getStudentWorkspace(uid).catch(() => undefined);
        return;
      }
      if (role === "coordinator") {
        if (href.endsWith("/assessments")) {
          void liveCoordinatorApi.getAssessmentsHub(uid).catch(() => undefined);
        } else if (href.endsWith("/certificates")) {
          void liveCoordinatorApi.listCertificatesQueue(uid).catch(() => undefined);
        } else if (href.endsWith("/programs")) {
          void liveCoordinatorApi.getWorkspace(uid).catch(() => undefined);
          void liveCoordinatorApi.getCoursesSummary(uid).catch(() => undefined);
        } else if (href === effectiveBaseRoute) {
          void liveCoordinatorApi.getOverview(uid).catch(() => undefined);
        } else {
          void liveCoordinatorApi.getWorkspace(uid).catch(() => undefined);
        }
      }
    },
    [router, activeUser?.id, role, effectiveBaseRoute]
  );

  // Warm core portal caches silently in background once per session so sidebar clicks are instant
  React.useEffect(() => {
    const uid = activeUser?.id;
    if (!uid) return;
    if (role === "applicant") {
      void liveLearningApi.getStudentWorkspace(uid).catch(() => undefined);
      return;
    }
    if (role === "coordinator") {
      void liveCoordinatorApi.getWorkspace(uid).catch(() => undefined);
      void liveCoordinatorApi.getCoursesSummary(uid).catch(() => undefined);
      void liveCoordinatorApi.getAssessmentsHub(uid).catch(() => undefined);
      void liveCoordinatorApi.listCertificatesQueue(uid).catch(() => undefined);
    }
  }, [activeUser?.id, role]);

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        aria-label="Dashboard navigation"
        className={cn(
          "no-print flex h-full flex-col bg-[#14265B] text-white transition-all duration-200",
          collapsed ? "w-[74px]" : "w-64"
        )}
      >
        {isStudentPortal && !collapsed ? (
          <div className="relative flex flex-col items-center border-b border-white/10 px-4 py-5 text-center">
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                className="hidden lg:inline-flex absolute right-2 top-2 h-7 w-7 items-center justify-center rounded-[8px] text-white/70 hover:bg-[#1F3A7A] hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <Link
              href={effectiveBaseRoute}
              className="inline-flex items-center justify-center rounded-[12px] bg-white px-3 py-2 shadow-sm"
            >
              <Image
                src={brandConfig.logos.officialPng}
                alt={brandConfig.organizationName}
                width={120}
                height={52}
                priority
                className="h-12 w-auto object-contain"
              />
            </Link>
            <p className="mt-3 font-serif text-base font-bold leading-snug text-white">
              Songa Scholars Foundation
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#EF863E]">
              Preparation Before Opportunity.
            </p>
          </div>
        ) : (
          <>
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <Logo
                variant={collapsed ? "mark" : "full"}
                tone="light"
                href={effectiveBaseRoute}
              />
              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-white/80 hover:bg-[#1F3A7A] hover:text-white cursor-pointer"
                >
                  {collapsed ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronLeft className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>

            {!collapsed && (
              <div className="border-b border-white/10 px-4 py-3">
                <p className="text-[11px] font-bold tracking-wider text-[#EF863E] uppercase">
                  {portalProgram ? portalProgram.name : roleDef.label}
                </p>
                <p className="mt-0.5 text-xs text-white/75">
                  {portalProgram
                    ? `${portalProgram.shortName} Portal`
                    : roleDef.programScopeLabel}
                </p>
              </div>
            )}
          </>
        )}

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4 [scrollbar-color:#3A5596_transparent] [scrollbar-width:thin]">
          {groupedSections.map((group) => (
            <div key={group.section} className="space-y-1">
              {!collapsed ? (
                <p
                  className={cn(
                    "px-3 pb-1 font-bold",
                    isStudentPortal
                      ? "text-xs text-white/70"
                      : "text-[10px] tracking-widest text-white/50 uppercase"
                  )}
                >
                  {t(group.section)}
                </p>
              ) : (
                <div className="mx-2 my-1 h-px bg-white/10" aria-hidden="true" />
              )}
              {group.items.map((item) => {
                const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
                const basePath = item.href.split("?")[0];
                const isActive =
                  basePath === effectiveBaseRoute
                    ? pathname === basePath
                    : pathname.startsWith(basePath);

                if (item.children && item.children.length > 0 && !collapsed) {
                  const anyChildActive = item.children.some((ch) =>
                    pathname.startsWith(ch.href.split("?")[0])
                  );
                  const isOpen = expandedGroups[item.label] ?? anyChildActive;
                  return (
                    <div key={item.label} className="space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [item.label]: !isOpen,
                          }))
                        }
                        className={cn(
                          "relative flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-sm font-medium transition-colors cursor-pointer",
                          anyChildActive
                            ? "bg-[#1F3A7A] font-bold text-white"
                            : "text-white/85 hover:bg-[#1F3A7A]/60 hover:text-white"
                        )}
                      >
                        {anyChildActive && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-[#EF863E]"
                          />
                        )}
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/70" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/70" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="ml-4 space-y-0.5 border-l border-white/15 pl-2.5">
                          {item.children.map((ch) => {
                            const ChildIcon = ICON_MAP[ch.icon] ?? BookOpen;
                            const chPath = ch.href.split("?")[0];
                            const chActive =
                              !ch.href.includes("?") && pathname === chPath;
                            return (
                              <Link
                                key={ch.href}
                                href={ch.href}
                                onClick={onNavigate}
                                onMouseEnter={() => handlePrefetchNav(chPath)}
                                onFocus={() => handlePrefetchNav(chPath)}
                                className={cn(
                                  "flex items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-xs font-medium transition-colors",
                                  chActive
                                    ? "bg-[#EF863E] font-bold text-white"
                                    : "text-white/75 hover:bg-[#1F3A7A]/60 hover:text-white"
                                )}
                              >
                                <ChildIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{ch.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                const linkEl = (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    onMouseEnter={() => handlePrefetchNav(item.href)}
                    onFocus={() => handlePrefetchNav(item.href)}
                    className={cn(
                      "relative flex items-center gap-3 rounded-[8px] px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? isStudentPortal
                          ? "bg-[#EF863E] font-bold text-white shadow-xs"
                          : "bg-[#1F3A7A] font-bold text-white"
                        : "text-white/80 hover:bg-[#1F3A7A]/60 hover:text-white",
                      collapsed && "justify-center px-2"
                    )}
                  >
                    {isActive && !isStudentPortal && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-[#EF863E]"
                      />
                    )}
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{t(item.label)}</span>}
                  </Link>
                );

                if (collapsed) {
                  return (
                    <Tooltip key={item.href}>
                      <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                      <TooltipContent side="right">{t(item.label)}</TooltipContent>
                    </Tooltip>
                  );
                }

                return linkEl;
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-2">
          <button
            type="button"
            onClick={onLogout}
            className={cn(
              "flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-sm font-bold text-white/85 hover:bg-[#0E1B42] hover:text-white cursor-pointer",
              collapsed && "justify-center px-2"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>{t("Logout")}</span>}
          </button>
        </div>
      </aside>
    </TooltipProvider>
  );
}

export interface DashboardHeaderProps {
  title: string;
  role: RoleKey;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
}

export function DashboardHeader({
  title,
  role,
  onOpenMobileMenu,
  onLogout,
}: DashboardHeaderProps) {
  const pathname = usePathname() || "/";
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const roleDef = ROLES_CONFIG[role];
  const effectiveBaseRoute =
    role === "coordinator"
      ? getCoordinatorPortalBaseRoute(user, state.db.programs)
      : roleDef.baseRoute;
  const isDashboardHome = pathname === effectiveBaseRoute;

  const departmentLine = React.useMemo(
    () =>
      user && (role === "manager" || role === "mentor")
        ? departmentsOf(state.db, user)
            .map((p, _, all) => (all.length > 1 ? p.shortName || p.name : p.name))
            .join(" and ")
        : "",
    [role, user, state.db]
  );

  const portalHeading = React.useMemo(() => {
    if (role !== "coordinator") return title;
    const assignedIds = user?.assignedProgramIds ?? [];
    const matchedProgram =
      assignedIds.length > 0
        ? state.db.programs.find((p) => assignedIds.includes(p.id))
        : undefined;
    const email = (user?.email ?? "").toLowerCase();
    const programLabel =
      matchedProgram?.name ??
      (email.includes("girls")
        ? "Songa Girls Initiative"
        : email.includes("leadership")
          ? "Songa Leadership Academy"
          : null);
    if (!programLabel) return title;
    if (isDashboardHome) return `${programLabel} Portal`;
    return `${programLabel} · ${title}`;
  }, [role, title, isDashboardHome, user?.assignedProgramIds, user?.email, state.db.programs]);
  const router = useRouter();
  const [headerSearch, setHeaderSearch] = React.useState("");
  const isStudentPortal = role === "applicant";
  const { t } = useLanguage();
  const hasCourse = useHasCourse(user?.id);
  const fullMenu = hasCourse || user?.role === "participant";
  const { items, loading: loadingItems, markRead, markAllRead } = useNotifications();

  if (isStudentPortal) {
    return (
      <header className="no-print sticky top-0 z-30 border-b border-[#E5E7EB] bg-white px-3 py-2 sm:px-6 sm:py-3">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex flex-1 items-center gap-2 min-w-0 sm:gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="shrink-0 lg:hidden border-[#E5E7EB] text-[#14265B]"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = headerSearch.trim();
                router.push(
                  q
                    ? `/applicant/courses?q=${encodeURIComponent(q)}`
                    : "/applicant/courses"
                );
              }}
              className="relative w-full max-w-md"
            >
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder={t("Search")}
                aria-label="Search courses"
                className="h-10 w-full rounded-full border border-[#E5E7EB] bg-[#F5F6FA] pl-10 pr-2 sm:pr-4 text-sm text-[#1E293B] placeholder:text-[#64748B] focus:border-[#EF863E] focus:bg-white focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 sm:gap-3">
            <NotificationDropdown
              tone="light"
              notifications={items}
              loading={loadingItems}
              onMarkRead={(id) => void markRead(id)}
              onMarkAllRead={() => void markAllRead()}
              viewAllHref={`${effectiveBaseRoute}/notifications`}
            />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 hover:bg-[#F5F6FA] transition-colors cursor-pointer"
                  aria-label="User menu"
                >
                  <UserAvatar
                    firstName={user?.firstName}
                    lastName={user?.lastName}
                    avatarUrl={user?.avatarUrl}
                    size="sm"
                  />
                  <div className="hidden text-left md:block">
                    <p className="text-sm font-bold leading-tight text-[#14265B]">
                      {user
                        ? formatPersonName(user.firstName, user.lastName)
                        : "My account"}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {fullMenu ? "Student" : "Applicant"}
                    </p>
                  </div>
                  <ChevronDown className="hidden h-4 w-4 text-[#64748B] md:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="text-xs font-medium text-[#64748B]">
                  {user?.email ?? "Signed-in account"}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/applicant/profile">{t("My Profile")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/applicant/settings">{t("Settings")}</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={onLogout}
                  className="text-[#B91C1C]"
                >
                  {t("Logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#9E4A18] bg-[#C26227] text-white shadow-sm px-3 py-2 sm:px-6 sm:py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="shrink-0 lg:hidden border-white/30 bg-white/15 text-white hover:bg-white/25 hover:text-white"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            {departmentLine && (
              <p className="truncate text-xs font-semibold text-white/90">{departmentLine}</p>
            )}
            <h1 className="truncate font-serif text-lg font-bold text-white sm:text-xl">
              {portalHeading}
            </h1>
            {!isDashboardHome && (
              <Breadcrumbs className="mb-0 hidden sm:block [&_a]:text-white/85 [&_a:hover]:text-white [&_span]:text-white [&_svg]:text-white/75" />
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationDropdown
            tone="dark"
            notifications={items}
            loading={loadingItems}
            onMarkRead={(id) => void markRead(id)}
            onMarkAllRead={() => void markAllRead()}
            viewAllHref={`${effectiveBaseRoute}/notifications`}
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full p-1 pr-2 hover:bg-white/15 transition-colors cursor-pointer"
                aria-label="User menu"
              >
                <span className="rounded-full ring-2 ring-white/50">
                  <UserAvatar
                    firstName={user?.firstName}
                    lastName={user?.lastName}
                    avatarUrl={user?.avatarUrl}
                    size="sm"
                  />
                </span>
                <span className="hidden md:inline text-sm font-bold text-white">
                  {user ? formatPersonName(user.firstName, user.lastName) : roleDef.label}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="text-xs font-medium text-[#64748B]">
                {user?.email ?? "Signed-in account"}
              </DropdownMenuLabel>
              {siteConfig.demoMode && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => state.setRoleSwitcherOpen(true)}
                  >
                    Switch role – 
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onLogout} className="text-[#B91C1C]">
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

export function DashboardShell({
  role,
  pageTitle,
  children,
}: {
  role: RoleKey;
  pageTitle: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { t } = useLanguage();
  // Staff see the title in the top bar. The student dashboard and classroom have their own heading.
  const showTitle =
    role === "applicant" &&
    pathname !== "/applicant" &&
    !pathname.startsWith("/applicant/my-courses/");
  // The classroom has its own bar with the lesson buttons.
  const showBottomNav = role === "applicant" && !pathname.startsWith("/applicant/my-courses/");
  const user = getActiveDemoUser(useDemoStore());
  const hasCourse = useHasCourse(user?.id) || user?.role === "participant";
  // On a new device this is not known yet, and the menu depends on it. The answer is kept,
  // and the page below uses the same saved data.
  const learnerId = role === "applicant" && !siteConfig.demoMode ? user?.id : undefined;
  React.useEffect(() => {
    if (!learnerId || hasCourse) return;
    void liveLearningApi
      .getStudentWorkspace<{ enrolledCourses: unknown[] }>(learnerId)
      .then((data) => rememberHasCourse(learnerId, data.enrolledCourses.length > 0))
      .catch(() => undefined);
  }, [learnerId, hasCourse]);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const collapsed = useDemoStore((s) => s.sidebarCollapsed);
  const setCollapsed = useDemoStore((s) => s.setSidebarCollapsed);
  const setSession = useDemoStore((s) => s.setSession);

  // When the sign-in has ended, ask the person to sign in again and bring them back here.
  React.useEffect(() => {
    if (siteConfig.demoMode) return;
    let checking = false;
    setOnUnauthorizedHandler(() => {
      if (checking) return;
      checking = true;
      void isSignedOutOnServer().then((signedOut) => {
        checking = false;
        if (!signedOut || !useDemoStore.getState().session) return;
        useDemoStore.getState().importDatabase(createEmptyLiveDatabase());
        setSession(null);
        toast.info("Please sign in again to continue.");
      });
    });
    return () => setOnUnauthorizedHandler(null);
  }, [setSession]);

  const handleLogout = async () => {
    if (!siteConfig.demoMode) {
      try {
        await liveAuthApi.logout();
      } catch {
        // Proceed with local cleanup even if cookie already expired
      }
      await clearPrivateIndexedDbCache();
      useDemoStore.getState().importDatabase(createEmptyLiveDatabase());
    }
    setSession(null);
    toast.success("You are signed out.");
    router.push("/login");
  };

  return (
    <div
      data-app
      className="flex min-h-screen w-full overflow-x-clip bg-[#F5F6FA] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] dark:bg-slate-950"
    >
      <div className="hidden lg:block shrink-0">
        <div className="sticky top-0 h-screen">
          <DashboardSidebar
            role={role}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed(!collapsed)}
            onLogout={handleLogout}
          />
        </div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="w-[85vw] max-w-[280px] p-0 bg-[#14265B] border-0"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Dashboard Navigation</SheetTitle>
          </SheetHeader>
          <DashboardSidebar
            role={role}
            onLogout={handleLogout}
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="flex flex-1 flex-col min-w-0 max-w-full">
        <DashboardHeader
          title={pageTitle}
          role={role}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onLogout={handleLogout}
        />
        <main
          id="main-content"
          className={cn(
            "flex-1 w-full min-w-0 px-3 py-4 sm:p-6",
            showBottomNav && "max-lg:pb-[calc(80px+env(safe-area-inset-bottom))]"
          )}
        >
          {role === "applicant" && <OfflineSupport />}
          {showTitle && (
            <h1 className="mb-4 font-serif text-2xl font-bold text-[#14265B] dark:text-slate-100">
              {t(pageTitle)}
            </h1>
          )}
          <DepartmentBar />
          <StaffLoadNotice />
          <MyDepartmentNotice />
          {children}
        </main>
      </div>
      {showBottomNav && (
        <LearnerBottomNav hasCourse={hasCourse} onOpenMenu={() => setMobileOpen(true)} />
      )}
    </div>
  );
}
