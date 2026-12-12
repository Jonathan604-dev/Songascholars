"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SecondaryButton } from "@/components/shared/ActionButtons";

// In-memory route tracking so Next.js SPA transitions know whether an
// internal previous page exists in history without touching persistent storage.
let currentTrackedPathname: string | null = null;
let hasPreviousTrackedPage = false;

export function RouteHistoryTracker() {
  const pathname = usePathname();

  React.useEffect(() => {
    if (currentTrackedPathname && currentTrackedPathname !== pathname) {
      hasPreviousTrackedPage = true;
    }
    currentTrackedPathname = pathname;
  }, [pathname]);

  return null;
}

export function AuthBackButton({
  variant = "pill-on-light",
}: {
  variant?: "pill-on-dark" | "pill-on-light" | "full-button";
}) {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined") {
      const sameOriginReferrer =
        Boolean(document.referrer) &&
        document.referrer.startsWith(window.location.origin);

      if ((hasPreviousTrackedPage || sameOriginReferrer) && window.history.length > 1) {
        router.back();
        return;
      }
    }
    router.push("/");
  };

  if (variant === "full-button") {
    return (
      <SecondaryButton type="button" className="w-full" onClick={handleBack}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back</span>
      </SecondaryButton>
    );
  }

  if (variant === "pill-on-dark") {
    return (
      <button
        type="button"
        onClick={handleBack}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#14265B] shadow-xs transition-colors hover:bg-[#FDEEE3]"
      >
        <ArrowLeft className="h-3.5 w-3.5 text-[#D9702A]" aria-hidden="true" />
        <span>Back</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F5F6FA] px-3.5 py-1.5 text-xs font-bold text-[#14265B] transition-colors hover:bg-[#E6EAF4]"
    >
      <ArrowLeft className="h-3.5 w-3.5 text-[#D9702A]" aria-hidden="true" />
      <span>Back</span>
    </button>
  );
}
