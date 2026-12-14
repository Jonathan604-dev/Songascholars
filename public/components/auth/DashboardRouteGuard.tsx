"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoadingState } from "@/components/shared/States";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import {
  getActiveDemoUser,
  readSessionFromBrowser,
  useDemoStore,
} from "@/lib/store/demo-store";
import type { RoleKey } from "@/types";

export function DashboardRouteGuard({
  allowedRole,
  children,
}: {
  allowedRole: RoleKey;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const state = useDemoStore();
  const session = state.session;
  const user = getActiveDemoUser(state);
  const hydrateSession = state.hydrateSession;
  const setSession = state.setSession;

  React.useEffect(() => {
    const active = session ?? readSessionFromBrowser();
    if (!session && active) {
      hydrateSession();
      return;
    }

    if (!active) {
      setSession(null);
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    if (active.role !== allowedRole) {
      router.replace("/access-denied");
      return;
    }

    // Enforce dedicated URL separation between Leadership Academy & Girls Initiative
    if (allowedRole === "coordinator" && user) {
      const targetBase = getCoordinatorPortalBaseRoute(user, state.db.programs);
      if (targetBase !== "/coordinator") {
        const prefixMatch = pathname.match(
          /^\/(coordinator|girls-initiative|leadership-academy)(\/.*)?$/
        );
        if (prefixMatch && `/${prefixMatch[1]}` !== targetBase) {
          const rest = prefixMatch[2] ?? "";
          router.replace(`${targetBase}${rest}`);
        }
      }
    }
  }, [
    session,
    user,
    state.db.programs,
    hydrateSession,
    setSession,
    allowedRole,
    pathname,
    router,
  ]);

  if (!session || session.role !== allowedRole) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <LoadingState variant="cards" rows={3} />
      </div>
    );
  }

  return <>{children}</>;
}
