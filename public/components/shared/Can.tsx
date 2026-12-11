"use client";

import type { ReactNode } from "react";
import type {
  PermissionRecordContext,
  PermissionString,
} from "@/lib/permissions/can";
import { usePermission } from "@/lib/permissions/use-permission";

export interface CanProps {
  permission: PermissionString;
  record?: PermissionRecordContext;
  fallback?: ReactNode;
  children: ReactNode;
}

export function Can({ permission, record, fallback = null, children }: CanProps) {
  const { can } = usePermission();
  return can(permission, record) ? <>{children}</> : <>{fallback}</>;
}
