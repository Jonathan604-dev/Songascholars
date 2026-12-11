import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#14265B] text-white",
        orange: "border-[#EF863E] bg-[#FDEEE3] text-[#14265B]",
        success: "border-[#15803D]/30 bg-[#DCFCE7] text-[#15803D]",
        warning: "border-[#B45309]/30 bg-[#FEF3C7] text-[#B45309]",
        danger: "border-[#B91C1C]/30 bg-[#FEE2E2] text-[#B91C1C]",
        info: "border-[#1D4ED8]/30 bg-[#DBEAFE] text-[#1D4ED8]",
        neutral: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
        enrolled: "border-[#14265B] bg-[#DCFCE7] text-[#15803D]",
        outline: "border-[#E5E7EB] bg-white text-[#1E293B]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
