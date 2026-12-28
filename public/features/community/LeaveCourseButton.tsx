"use client";

import * as React from "react";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { communityApi } from "@/lib/api/community-api";
import { useLanguage } from "@/lib/i18n/useLanguage";

export function LeaveCourseButton({
  cohortId,
  courseName,
  onLeft,
}: {
  cohortId: string;
  courseName: string;
  onLeft: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mr-auto text-xs font-semibold text-[#64748B] hover:text-[#B91C1C] hover:underline dark:text-slate-400"
      >
        {t("Leave course")}
      </button>
      <ConfirmationDialog
        open={open}
        onOpenChange={setOpen}
        title={t("Leave this course?")}
        description={t("\"{0}\" will not be in your courses any more, and another learner can take your place. Your finished work is kept, but you must join or apply again to come back.", courseName)}
        confirmLabel={t("Yes, leave")}
        cancelLabel={t("Stay in the course")}
        variant="destructive"
        onConfirm={async () => {
          await communityApi.leaveCourse(cohortId);
          toast.success(t("You left \"{0}\".", courseName));
          await onLeft();
        }}
      />
    </>
  );
}
