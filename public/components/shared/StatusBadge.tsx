"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

const STATUS_STYLE_MAP: Record<
  string,
  { label: string; variant: BadgeVariant }
> = {
  // Application statuses (Section 9.1)
  draft: { label: "Draft", variant: "neutral" },
  submitted: { label: "Submitted", variant: "info" },
  under_review: { label: "Under Review", variant: "info" },
  information_required: { label: "Information Required", variant: "warning" },
  accepted: { label: "Accepted", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
  waitlisted: { label: "Waitlisted", variant: "warning" },
  withdrawn: { label: "Withdrawn", variant: "neutral" },
  enrolled: { label: "Enrolled", variant: "enrolled" },

  // Opportunity statuses
  open: { label: "Open", variant: "success" },
  closing_soon: { label: "Closing Soon", variant: "warning" },
  closed: { label: "Closed", variant: "neutral" },
  coming_soon: { label: "Coming in 2027", variant: "orange" },
  planned: { label: "Planned for 2027", variant: "orange" },

  // Content / Article
  scheduled: { label: "Scheduled", variant: "info" },
  published: { label: "Published", variant: "success" },
  unpublished: { label: "Unpublished", variant: "neutral" },
  archived: { label: "Archived", variant: "neutral" },
  changes_requested: { label: "Changes requested", variant: "warning" },

  // Contact messages
  new: { label: "New", variant: "info" },
  in_progress: { label: "In Progress", variant: "warning" },
  replied: { label: "Replied", variant: "success" },

  // Training sessions & attendance
  completed: { label: "Completed", variant: "success" },
  cancelled: { label: "Cancelled", variant: "danger" },
  rescheduled: { label: "Rescheduled", variant: "warning" },
  present: { label: "Present", variant: "success" },
  absent: { label: "Absent", variant: "danger" },
  late: { label: "Late", variant: "warning" },
  excused: { label: "Excused", variant: "info" },

  // Certificates & accounts & finance
  pending: { label: "Pending", variant: "warning" },
  pending_verification: { label: "Pending Verification", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  issued: { label: "Issued", variant: "success" },
  active: { label: "Active", variant: "success" },
  paused: { label: "Paused", variant: "warning" },
  deactivated: { label: "Deactivated", variant: "danger" },
  available: { label: "Available", variant: "success" },
  out_of_stock: { label: "Out of Stock", variant: "danger" },
  graded: { label: "Graded", variant: "success" },
  overdue: { label: "Overdue", variant: "danger" },
  not_started: { label: "Not Started", variant: "neutral" },
  upcoming: { label: "Upcoming", variant: "info" },
  past: { label: "Past", variant: "neutral" },
  success: { label: "Success", variant: "success" },
  failed: { label: "Failed", variant: "danger" },
};

export interface StatusBadgeProps {
  status: string;
  labelOverride?: string;
  className?: string;
}

export function StatusBadge({
  status,
  labelOverride,
  className,
}: StatusBadgeProps) {
  const { t, language } = useLanguage();
  const safeStatus = typeof status === "string" && status.trim() ? status : "active";
  const key = safeStatus.toLowerCase();
  const mapped = STATUS_STYLE_MAP[key] ?? {
    label: safeStatus.replace(/_/g, " "),
    variant: "neutral" as BadgeVariant,
  };

  return (
    <Badge
      variant={mapped.variant}
      className={cn("capitalize whitespace-nowrap", className)}
    >
      {/* In Kinyarwanda "Open" on a button and "open" as a state are different words */}
      {language === "rw" && key === "open" && !labelOverride
        ? "Rirafunguye"
        : t(labelOverride ?? mapped.label)}
    </Badge>
  );
}
