"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { refreshAfterStaffWrite, staffLoadStatus } from "@/lib/api/staff-sync";

/** Says that some information did not load, so an empty list is not mistaken for "nothing here". */
export function StaffLoadNotice() {
  const failed = React.useSyncExternalStore(
    staffLoadStatus.subscribe,
    staffLoadStatus.failed,
    () => false
  );
  const [trying, setTrying] = React.useState(false);
  if (!failed) return null;

  const tryAgain = async () => {
    setTrying(true);
    await refreshAfterStaffWrite();
    setTrying(false);
  };

  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#EF863E] bg-[#FDEEE3] p-4 text-sm text-[#14265B]"
    >
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#D9702A]" aria-hidden="true" />
        Some information did not load, so this page may be missing things. Wait a moment, then try
        again.
      </span>
      <Button type="button" size="sm" variant="secondary" disabled={trying} onClick={() => void tryAgain()}>
        {trying ? "Trying..." : "Try again"}
      </Button>
    </div>
  );
}
