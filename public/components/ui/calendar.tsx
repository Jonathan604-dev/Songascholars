"use client";

import * as React from "react";
import { DayPicker } from "react-day-picker";
import { cn } from "@/lib/utils/cn";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

export function Calendar({ className, ...props }: CalendarProps) {
  return (
    <DayPicker
      className={cn("p-2 text-sm text-[#1E293B]", className)}
      classNames={{
        months: "flex flex-col sm:flex-row gap-4",
        month: "space-y-3",
        month_caption: "flex items-center justify-between px-1 font-bold text-[#14265B]",
        nav: "flex items-center gap-1",
        button_previous:
          "inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7EB] hover:bg-[#E6EAF4]",
        button_next:
          "inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7EB] hover:bg-[#E6EAF4]",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-9 text-center text-xs font-bold text-[#64748B]",
        week: "flex w-full mt-1",
        day: "h-9 w-9 text-center text-sm p-0",
        day_button:
          "h-9 w-9 rounded-[8px] font-medium hover:bg-[#E6EAF4] focus-visible:outline-2 focus-visible:outline-[#EF863E] cursor-pointer",
        selected: "bg-[#14265B] text-white hover:bg-[#14265B]",
        today: "border border-[#EF863E] font-bold text-[#14265B]",
        outside: "text-[#64748B]/50",
        disabled: "text-[#64748B]/40 cursor-not-allowed",
      }}
      {...props}
    />
  );
}
