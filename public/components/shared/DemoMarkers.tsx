"use client";

import { Info, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";

export function DemoBadge({
  label = "Demo",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <Badge
      variant="orange"
      className={cn("text-[11px] font-bold uppercase tracking-wide", className)}
    >
      {label}
    </Badge>
  );
}

export function DemoBanner({ className }: { className?: string }) {
  const dismissed = useDemoStore((s) => s.demoBannerDismissed);
  const dismiss = useDemoStore((s) => s.dismissDemoBanner);

  if (dismissed) return null;

  return (
    <div
      role="region"
      aria-label="Demonstration notice"
      className={cn(
        "no-print flex items-center justify-between gap-3 border-b border-[#EF863E]/40 bg-[#FDEEE3] px-4 py-2 text-xs sm:text-sm text-[#14265B]",
        className
      )}
    >
      <div className="flex items-center gap-2 font-medium">
        <Info className="h-4 w-4 shrink-0 text-[#D9702A]" aria-hidden="true" />
        <span>
          <strong>Demonstration platform</strong> – data is simulated in your
          browser and does not represent live organizational records.
        </span>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss demonstration banner"
        className="rounded-[6px] p-1 text-[#14265B] hover:bg-[#EF863E]/20 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
