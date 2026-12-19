import { describe, expect, it } from "vitest";
import {
  normalizeBudget,
  normalizeEvaluation,
  normalizePlatformSettings,
  normalizeStaffUser,
  normalizeTransaction,
  permissionMatrixToEntries,
  rowsToPermissionMatrix,
} from "@/lib/api/staff-normalizers";
import { applyStaffData, STAFF_SOURCES } from "@/lib/api/staff-sync";
import { createEmptyLiveDatabase } from "@/lib/types/live-database";
import { DEFAULT_PERMISSION_MATRIX } from "@/lib/permissions/permission-matrix";

describe("staff normalizers", () => {
  it("maps snake_case finance rows (bigint strings, timestamps) to domain types", () => {
    const t = normalizeTransaction({
      id: "t1",
      type: "expense",
      category: "Transport",
      amount_rwf: "150000",
      date: "2026-03-04T00:00:00.000Z",
      program_id: null,
      reference: "TXN-1",
      approval_status: "approved",
      description: "Bus hire",
      recorded_by: "u1",
    });
    expect(t).toMatchObject({
      amountRwf: 150000,
      date: "2026-03-04",
      approvalStatus: "approved",
      programId: undefined,
      attachments: [],
    });
    expect(normalizeBudget({ id: "b", program_id: "p", year: 2026, allocated_rwf: "900" }))
      .toEqual({ id: "b", programId: "p", year: 2026, allocatedRwf: 900 });
  });

  it("maps staff directory rows including assigned programs", () => {
    const u = normalizeStaffUser({
      id: "u1",
      first_name: "Aline",
      last_name: "M",
      email: "a@x.rw",
      role: "coordinator",
      status: "active",
      assigned_program_ids: ["p1", "p2"],
    });
    expect(u).toMatchObject({ firstName: "Aline", role: "coordinator", assignedProgramIds: ["p1", "p2"] });
  });

  it("parses evaluation JSON columns and settings rows", () => {
    const e = normalizeEvaluation({
      id: "e",
      program_id: "p",
      objectives: ["Grow"],
      expected_outcomes: '["Jobs"]',
      indicators: [{ name: "Reach", target: "100", currentDemoValue: "40" }],
      status: "final",
      updated_at: "2026-01-01",
    });
    expect(e.expectedOutcomes).toEqual(["Jobs"]);
    expect(e.indicators[0]).toEqual({ name: "Reach", target: "100", currentDemoValue: "40" });

    const fallback = createEmptyLiveDatabase().platformSettings;
    const s = normalizePlatformSettings(
      { coordinators_can_approve_applications: true, default_page_size: 50 },
      fallback
    );
    expect(s.coordinatorsCanApproveApplications).toBe(true);
    expect(s.defaultPageSize).toBe(50);
    expect(s.lockoutAttempts).toBe(fallback.lockoutAttempts);
  });

  it("round-trips the permission matrix through role_permissions rows", () => {
    const entries = permissionMatrixToEntries(DEFAULT_PERMISSION_MATRIX);
    const rebuilt = rowsToPermissionMatrix(entries, DEFAULT_PERMISSION_MATRIX);
    expect(rebuilt).toEqual(DEFAULT_PERMISSION_MATRIX);
  });
});

describe("staff sync", () => {
  it("only replaces collections whose source was fetched", () => {
    const prev = createEmptyLiveDatabase();
    prev.sales = [{ id: "s", productId: "p", quantity: 1, unitPriceRwf: 1, date: "2026-01-01", channel: "Direct" }];
    const next = applyStaffData(prev, {
      budgets: { items: [{ id: "b", program_id: "p", year: 2026, allocated_rwf: 5 }] },
    });
    expect(next.budgets).toHaveLength(1);
    expect(next.sales).toBe(prev.sales);
  });

  it("requests only sources the backend lets each role read", () => {
    expect(STAFF_SOURCES.finance).not.toContain("users");
    expect(STAFF_SOURCES.content_editor).not.toContain("transactions");
    expect(STAFF_SOURCES.manager).not.toContain("auditLogs");
  });
});
