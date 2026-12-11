"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoadingState } from "@/components/shared/States";
import { readSessionFromBrowser, useDemoStore } from "@/lib/store/demo-store";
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
  const session = useDemoStore((s) => s.session);
  const hydrateSession = useDemoStore((s) => s.hydrateSession);
  const setSession = useDemoStore((s) => s.setSession);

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
    }
  }, [session, hydrateSession, setSession, allowedRole, pathname, router]);

  if (!session || session.role !== allowedRole) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <LoadingState variant="cards" rows={3} />
      </div>
    );
  }

  return <>{children}</>;
}
