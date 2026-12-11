import { describe, expect, it } from "vitest";
import { createSeedDatabase } from "@/lib/mock-data/seed";
import { getPermittedCommandResults } from "@/components/dashboard/DashboardCommandPalette";
import { ROLES_CONFIG } from "@/lib/config/roles.config";

describe("Phase 3 command palette & role navigation scoping", () => {
  const db = createSeedDatabase(new Date("2027-01-15T00:00:00Z"));
  const applicant = db.users.find((u) => u.role === "applicant")!;
  const participant = db.users.find((u) => u.role === "participant")!;
  const admin = db.users.find((u) => u.role === "admin")!;
  const content = db.users.find((u) => u.role === "content_editor")!;

  it("limits applicant command palette to own applications and excludes users/articles", () => {
    const results = getPermittedCommandResults("applicant", applicant, db);
    const groups = new Set(results.map((r) => r.group));
    expect(groups.has("Pages")).toBe(true);
    expect(groups.has("Applications")).toBe(true);
    expect(groups.has("Users")).toBe(false);
    expect(groups.has("Articles")).toBe(false);

    // Aline Uwase has 2 own applications in seed
    const appResults = results.filter((r) => r.group === "Applications");
    expect(appResults.length).toBe(2);
  });

  it("excludes applications and users from participant command palette", () => {
    const results = getPermittedCommandResults("participant", participant, db);
    const groups = new Set(results.map((r) => r.group));
    expect(groups.has("Applications")).toBe(false);
    expect(groups.has("Users")).toBe(false);
    expect(groups.has("Opportunities")).toBe(true);
  });

  it("includes users and articles for admin command palette", () => {
    const results = getPermittedCommandResults("admin", admin, db);
    const groups = new Set(results.map((r) => r.group));
    expect(groups.has("Users")).toBe(true);
    expect(groups.has("Articles")).toBe(true);
    expect(groups.has("Applications")).toBe(true);
  });

  it("includes articles but not users/applications for content_editor", () => {
    const results = getPermittedCommandResults("content_editor", content, db);
    const groups = new Set(results.map((r) => r.group));
    expect(groups.has("Articles")).toBe(true);
    expect(groups.has("Users")).toBe(false);
    expect(groups.has("Applications")).toBe(false);
  });

  it("provides shared notifications, profile, and settings paths in roles config", () => {
    Object.values(ROLES_CONFIG).forEach((roleDef) => {
      const hrefs = roleDef.navItems.map((i) => i.href);
      expect(hrefs).toContain(`${roleDef.baseRoute}/notifications`);
      expect(hrefs).toContain(`${roleDef.baseRoute}/profile`);
      // super_admin uses /super-admin/settings for system settings
      expect(hrefs).toContain(`${roleDef.baseRoute}/settings`);
    });
  });
});
