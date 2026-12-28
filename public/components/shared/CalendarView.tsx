"use client";

import * as React from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

export interface CalendarItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  timeLabel?: string;
  category?: string;
}

export interface CalendarViewProps {
  items: CalendarItem[];
  onSelectItem?: (item: CalendarItem) => void;
  className?: string;
}

export function CalendarView({
  items,
  onSelectItem,
  className,
}: CalendarViewProps) {
  const { t } = useLanguage();
  const [viewMode, setViewMode] = React.useState<"month" | "week">("month");
  const [cursorDate, setCursorDate] = React.useState<Date>(new Date());
  // The day that shows all its items, not only the first two.
  const [openDay, setOpenDay] = React.useState<string | null>(null);

  const days = React.useMemo(() => {
    if (viewMode === "week") {
      const start = startOfWeek(cursorDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const monthStart = startOfMonth(cursorDate);
    const monthEnd = endOfMonth(cursorDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const result: Date[] = [];
    let d = gridStart;
    while (d <= gridEnd) {
      result.push(d);
      d = addDays(d, 1);
    }
    return result;
  }, [cursorDate, viewMode]);

  const move = (dir: -1 | 1) => {
    if (viewMode === "week") {
      setCursorDate((d) => addDays(d, dir * 7));
    } else {
      setCursorDate((d) => (dir === -1 ? subMonths(d, 1) : addMonths(d, 1)));
    }
  };

  return (
    <div className={cn("space-y-4 rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-sm", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t("Previous period")}
            onClick={() => move(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h3 className="min-w-[140px] text-center font-serif text-base font-bold text-[#14265B]">
            {format(cursorDate, "MMMM yyyy")}
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t("Next period")}
            onClick={() => move(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCursorDate(new Date())}
          >
            {t("Today")}
          </Button>
        </div>

        <Tabs
          value={viewMode}
          onValueChange={(v) => setViewMode(v as "month" | "week")}
        >
          <TabsList>
            <TabsTrigger value="month">{t("Month")}</TabsTrigger>
            <TabsTrigger value="week">{t("Week")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-[#64748B]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <div key={day} className="py-1">
            {t(day)}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const dayItems = items.filter((item) => {
            try {
              return isSameDay(parseISO(item.date), day);
            } catch {
              return false;
            }
          });
          const isToday = isSameDay(day, new Date());
          const inMonth =
            viewMode === "week" ? true : isSameMonth(day, cursorDate);

          return (
            <div
              key={day.toISOString()}
              className={cn(
                "min-h-[84px] rounded-[8px] border p-1.5 text-left transition-colors",
                inMonth
                  ? "border-[#E5E7EB] bg-white"
                  : "border-[#E5E7EB]/50 bg-[#F5F6FA] opacity-60",
                isToday && "border-[#EF863E] bg-[#FDEEE3]/30"
              )}
            >
              <span
                className={cn(
                  "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                  isToday
                    ? "bg-[#14265B] text-[#EF863E]"
                    : "text-[#14265B]"
                )}
              >
                {format(day, "d")}
              </span>
              <div className="mt-1 space-y-1">
                {(openDay === day.toISOString() ? dayItems : dayItems.slice(0, 2)).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectItem?.(item)}
                    className="block w-full truncate rounded-[4px] bg-[#E6EAF4] px-1.5 py-0.5 text-left text-[11px] font-bold text-[#14265B] hover:bg-[#EF863E] cursor-pointer"
                    title={`${item.timeLabel ? `${item.timeLabel} · ` : ""}${item.title}`}
                  >
                    {item.timeLabel ? `${item.timeLabel} ` : ""}
                    {item.title}
                  </button>
                ))}
                {dayItems.length > 2 && (
                  <button
                    type="button"
                    aria-expanded={openDay === day.toISOString()}
                    onClick={() =>
                      setOpenDay((d) => (d === day.toISOString() ? null : day.toISOString()))
                    }
                    className="block px-1 text-left text-[10px] font-bold text-[#64748B] hover:underline"
                  >
                    {openDay === day.toISOString() ? t("Show less") : t("+{0} more", dayItems.length - 2)}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
