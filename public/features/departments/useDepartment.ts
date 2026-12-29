"use client";

import * as React from "react";
import { filterDbByDepartment } from "@/features/departments/department-scope";
import { useDemoStore } from "@/lib/store/demo-store";

/** The department an administrator chose at the top of the page. `id` is null for all of them. */
export function useDepartment() {
  const role = useDemoStore((s) => s.session?.role);
  const chosen = useDemoStore((s) => s.departmentId);
  const all = useDemoStore((s) => s.db.programs);
  const isAdmin = role === "admin" || role === "super_admin";
  const programs = React.useMemo(() => all.filter((p) => p.status !== "archived"), [all]);
  const current =
    isAdmin && programs.length > 1 ? programs.find((p) => p.id === chosen) : undefined;
  return { id: current?.id ?? null, name: current?.name ?? null, programs, isAdmin };
}

/** Everything on record, narrowed to the chosen department. */
export function useDepartmentDb() {
  const db = useDemoStore((s) => s.db);
  const { id } = useDepartment();
  return React.useMemo(() => filterDbByDepartment(db, id), [db, id]);
}
