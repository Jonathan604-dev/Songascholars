"use client";

import * as React from "react";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { communityApi } from "@/lib/api/community-api";

export function LeaveCourseButton({
  cohortId,
  courseName,
  onLeft,
}: {
  cohortId: string;
  courseName: string;
  onLeft: () => Promise<unknown>;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mr-auto text-xs font-semibold text-[#64748B] hover:text-[#B91C1C] hover:underline dark:text-slate-400"
      >
        Leave course
      </button>
      <ConfirmationDialog
        open={open}
        onOpenChange={setOpen}
        title="Leave this course?"
        description={`"${courseName}" will not be in your courses any more, and another learner can take your place. Your finished work is kept, but you must join or apply again to come back.`}
        confirmLabel="Yes, leave"
        cancelLabel="Stay in the course"
        variant="destructive"
        onConfirm={async () => {
          await communityApi.leaveCourse(cohortId);
          toast.success(`You left "${courseName}".`);
          await onLeft();
        }}
      />
    </>
  );
}
