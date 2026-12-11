"use client";

import { useMemo } from "react";
import {
  can,
  canAccessMinorSensitiveData,
  type PermissionRecordContext,
  type PermissionString,
} from "@/lib/permissions/can";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export function usePermission() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  return useMemo(
    () => ({
      user,
      can: (permission: PermissionString, record?: PermissionRecordContext) =>
        can(user, permission, record, {
          matrix: state.db.permissionMatrix,
          coordinatorsCanApproveApplications:
            state.db.platformSettings.coordinatorsCanApproveApplications,
          allUsers: state.db.users,
        }),
      canAccessMinorSensitiveData: (programId?: string) =>
        canAccessMinorSensitiveData(user, programId),
    }),
    [
      user,
      state.db.permissionMatrix,
      state.db.platformSettings.coordinatorsCanApproveApplications,
      state.db.users,
    ]
  );
}
