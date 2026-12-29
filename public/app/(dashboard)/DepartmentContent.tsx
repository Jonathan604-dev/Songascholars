"use client";

import * as React from "react";
import { useDepartment } from "@/features/departments/useDepartment";

/** Starts a page fresh when an administrator changes department, so no old filter stays behind. */
export function DepartmentContent({ children }: { children: React.ReactNode }) {
  const { id } = useDepartment();
  return <React.Fragment key={id ?? "all"}>{children}</React.Fragment>;
}
