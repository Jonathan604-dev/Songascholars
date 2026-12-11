import { describe, expect, it } from "vitest";
import { can, canAccessMinorSensitiveData } from "@/lib/permissions/can";
import { createSeedUsers } from "@/lib/mock-data/users";

describe("permission matrix & safeguarding rules", () => {
  const users = createSeedUsers(new Date("2027-01-15T00:00:00Z"));
  const applicant = users.find((u) => u.role === "applicant")!;
  const coordinator = users.find((u) => u.role === "coordinator")!;
  const manager = users.find((u) => u.role === "manager")!;
  const admin = users.find((u) => u.role === "admin")!;
  const superAdmin = users.find((u) => u.role === "super_admin")!;

  it("enforces coordinator approval restriction unless setting is enabled", () => {
    expect(
      can(coordinator, "applications:approve", {
        programId: "prg_leadership_academy",
      })
    ).toBe(false);

    expect(
      can(
        coordinator,
        "applications:approve",
        { programId: "prg_leadership_academy" },
        { coordinatorsCanApproveApplications: true }
      )
    ).toBe(true);
  });

  it("allows manager approval only for assigned programs", () => {
    expect(
      can(manager, "applications:approve", {
        programId: "prg_leadership_academy",
      })
    ).toBe(true);
    expect(
      can(manager, "applications:approve", {
        programId: "prg_unassigned",
      })
    ).toBe(false);
  });

  it("prevents admin from editing or assigning super_admin", () => {
    expect(
      can(admin, "users:edit", {
        targetRole: "super_admin",
        targetUserId: superAdmin.id,
      })
    ).toBe(false);
    expect(
      can(superAdmin, "users:edit", {
        targetRole: "admin",
        targetUserId: admin.id,
      })
    ).toBe(true);
  });

  it("protects last active super_admin from deactivation/deletion", () => {
    expect(
      can(
        superAdmin,
        "users:delete",
        { targetRole: "super_admin", targetUserId: superAdmin.id },
        { allUsers: users }
      )
    ).toBe(false);
  });

  it("restricts minor sensitive data reveal to authorized roles", () => {
    expect(canAccessMinorSensitiveData(applicant)).toBe(false);
    expect(
      canAccessMinorSensitiveData(coordinator, "prg_leadership_academy")
    ).toBe(true);
    expect(
      canAccessMinorSensitiveData(coordinator, "prg_girls_initiative")
    ).toBe(false);
    expect(canAccessMinorSensitiveData(admin)).toBe(true);
  });
});
