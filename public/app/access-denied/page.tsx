"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { getDashboardBaseRoute } from "@/lib/config/roles.config";
import { useDemoStore } from "@/lib/store/demo-store";

export default function AccessDeniedPage() {
  const session = useDemoStore((s) => s.session);
  const homeHref = session?.role ? getDashboardBaseRoute(session.role) : "/login";

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-[#F5F6FA] px-6 py-16 text-center"
    >
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#FEE2E2] text-[#B91C1C]">
        <ShieldAlert className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="text-xs font-bold tracking-widest text-[#B91C1C] uppercase">
        403 · Access Denied
      </p>
      <h1 className="mt-2 font-serif text-3xl font-bold text-[#14265B]">
        You do not have permission to view this portal
      </h1>
      <p className="mt-3 max-w-md text-sm text-[#64748B]">
        Your current demo role does not permit access to this route. Return to
        your assigned dashboard or switch roles using the demo switcher.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <PrimaryButton asChild>
          <Link href={homeHref}>
            {session ? "Go to My Dashboard" : "Sign in"}
          </Link>
        </PrimaryButton>
        <SecondaryButton asChild>
          <Link href="/">Return Home</Link>
        </SecondaryButton>
      </div>
    </main>
  );
}
