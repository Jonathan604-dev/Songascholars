import { subHours, subMinutes } from "date-fns";
import type { AuditLog, Notification } from "@/types";

export function createSeedSystem(now: Date = new Date()): {
  notifications: Notification[];
  auditLogs: AuditLog[];
} {
  const categories: Notification["category"][] = [
    "Application",
    "Training",
    "Event",
    "System",
    "Message",
    "Finance",
  ];
  const userIds = [
    "usr_demo_applicant",
    "usr_demo_participant",
    "usr_demo_techsister",
    "usr_demo_mentor",
    "usr_demo_coordinator",
    "usr_demo_manager",
    "usr_demo_content",
    "usr_demo_finance",
    "usr_demo_admin",
    "usr_demo_superadmin",
  ];

  // 50 Notifications
  const notifications: Notification[] = [];
  for (let i = 1; i <= 50; i++) {
    const userId = userIds[(i - 1) % userIds.length];
    const category = categories[(i - 1) % categories.length];
    notifications.push({
      id: `ntf_${String(i).padStart(3, "0")}`,
      userId,
      title: `Demo ${category} Notification #${i}`,
      body: `Sample update for ${category.toLowerCase()} activity in the Songa Scholars Foundation demo workspace.`,
      category,
      read: i % 3 === 0,
      createdAt: subHours(now, i * 4).toISOString(),
    });
  }

  // 200 Audit logs
  const modules = [
    "applications",
    "users",
    "programs",
    "training",
    "attendance",
    "content",
    "finance",
    "roles",
    "settings",
  ];
  const actions = ["view", "create", "edit", "approve", "export", "login"];
  const auditLogs: AuditLog[] = [];
  for (let i = 1; i <= 200; i++) {
    const userId = userIds[(i - 1) % userIds.length];
    const mod = modules[(i - 1) % modules.length];
    const action = actions[(i - 1) % actions.length];
    auditLogs.push({
      id: `aud_${String(i).padStart(3, "0")}`,
      userId,
      action,
      module: mod,
      timestamp: subMinutes(now, i * 45).toISOString(),
      description: `Demo ${action} action recorded in ${mod} module`,
      status: i % 25 === 0 ? "failed" : "success",
    });
  }

  return { notifications, auditLogs };
}
