"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Briefcase, FileText, Globe, Newspaper, Users } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { can } from "@/lib/permissions/can";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { RoleKey, User } from "@/types";
import type { DemoDatabase } from "@/lib/types/live-database";

export interface CommandSearchResult {
  id: string;
  group: "Pages" | "Applications" | "Opportunities" | "Users" | "Articles";
  label: string;
  hint?: string;
  href: string;
}

export function getPermittedCommandResults(
  role: RoleKey,
  user: User | null,
  db: DemoDatabase
): CommandSearchResult[] {
  const results: CommandSearchResult[] = [];
  const roleDef = ROLES_CONFIG[role];

  // 1. Permitted navigation routes for this role
  roleDef.navItems.forEach((item) => {
    results.push({
      id: `nav-${item.href}`,
      group: "Pages",
      label: item.label,
      hint: item.section,
      href: item.href,
    });
  });

  if (!user) return results;

  const permOpts = {
    matrix: db.permissionMatrix,
    coordinatorsCanApproveApplications:
      db.platformSettings.coordinatorsCanApproveApplications,
    allUsers: db.users,
  };

  // 2. Permitted Applications
  if (can(user, "applications:view", undefined, permOpts)) {
    db.applications
      .filter((app) =>
        can(
          user,
          "applications:view",
          { applicantId: app.applicantId, programId: app.programId },
          permOpts
        )
      )
      .slice(0, 8)
      .forEach((app) => {
        results.push({
          id: `app-${app.id}`,
          group: "Applications",
          label: `${app.reference} · ${app.personal.firstName} ${app.personal.lastName}`,
          hint: app.status.replace(/_/g, " "),
          href: `${roleDef.baseRoute}/applications`,
        });
      });
  }

  // 3. Permitted Opportunities
  if (can(user, "opportunities:view", undefined, permOpts)) {
    db.opportunities.slice(0, 6).forEach((opp) => {
      results.push({
        id: `opp-${opp.id}`,
        group: "Opportunities",
        label: opp.title,
        hint: opp.status.replace(/_/g, " "),
        href:
          role === "applicant"
            ? "/applicant/opportunities"
            : `/opportunities/${opp.slug}`,
      });
    });
  }

  // 4. Permitted Users (admin / super_admin only)
  if (can(user, "users:view", undefined, permOpts)) {
    db.users.slice(0, 8).forEach((u) => {
      results.push({
        id: `usr-${u.id}`,
        group: "Users",
        label: `${u.firstName} ${u.lastName}`,
        hint: `${u.role.replace(/_/g, " ")} · ${u.email}`,
        href: `${roleDef.baseRoute}/users`,
      });
    });
  }

  // 5. Permitted Content Articles (content_editor / admin / super_admin)
  if (can(user, "content:view", undefined, permOpts)) {
    db.articles.slice(0, 6).forEach((art) => {
      results.push({
        id: `art-${art.id}`,
        group: "Articles",
        label: art.title,
        hint: art.status,
        href:
          role === "content_editor"
            ? "/content/articles"
            : role === "admin"
              ? "/admin/content"
              : "/super-admin/website",
      });
    });
  }

  return results;
}

export function DashboardCommandPalette({
  role,
  open,
  onOpenChange,
}: {
  role: RoleKey;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const items = React.useMemo(
    () => (open ? getPermittedCommandResults(role, user, state.db) : []),
    [open, role, user, state.db]
  );

  const groups = ["Pages", "Applications", "Opportunities", "Users", "Articles"] as const;

  const groupIcon = (group: CommandSearchResult["group"]) => {
    switch (group) {
      case "Applications":
        return <FileText className="h-4 w-4 text-[#EF863E]" />;
      case "Opportunities":
        return <Briefcase className="h-4 w-4 text-[#14265B]" />;
      case "Users":
        return <Users className="h-4 w-4 text-[#14265B]" />;
      case "Articles":
        return <Newspaper className="h-4 w-4 text-[#14265B]" />;
      default:
        return <Globe className="h-4 w-4 text-[#14265B]" />;
    }
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search permitted pages and records..." />
      <CommandList>
        <CommandEmpty>No matching permitted items found.</CommandEmpty>
        {groups.map((group) => {
          const groupItems = items.filter((i) => i.group === group);
          if (groupItems.length === 0) return null;
          return (
            <CommandGroup key={group} heading={group}>
              {groupItems.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`${item.label} ${item.hint ?? ""}`}
                  onSelect={() => {
                    onOpenChange(false);
                    router.push(item.href);
                  }}
                >
                  {groupIcon(group)}
                  <span className="flex-1 truncate font-medium">{item.label}</span>
                  {item.hint && (
                    <span className="text-xs text-[#64748B] capitalize">
                      {item.hint}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>
    </CommandDialog>
  );
}
