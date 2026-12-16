"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar as CalendarIcon, Clock, Megaphone } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Calendar } from "@/components/ui/calendar";
import { formatDate, formatDateTime } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import type { Announcement } from "@/types";

export function StatCardRow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {children}
    </div>
  );
}

export interface ActivityFeedItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  status?: string;
}

export function ActivityFeed({
  title = "Recent Activity",
  items,
  emptyText = "No recent activity yet.",
}: {
  title?: string;
  items: ActivityFeedItem[];
  emptyText?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-[#64748B]">{emptyText}</p>
        ) : (
          <ul className="divide-y divide-[#E5E7EB]">
            {items.map((item) => (
              <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#14265B]">
                    {item.title}
                  </p>
                  {item.status && <StatusBadge status={item.status} />}
                </div>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {item.description}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  {formatDateTime(item.timestamp)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export interface UpcomingListItem {
  id: string;
  title: string;
  date: string;
  meta: string;
  href?: string;
  status?: string;
}

export function UpcomingList({
  title = "Upcoming",
  items,
  emptyText = "Nothing upcoming right now.",
}: {
  title?: string;
  items: UpcomingListItem[];
  emptyText?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-[#64748B]">{emptyText}</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-3"
              >
                <div className="min-w-0 space-y-1">
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="block truncate text-sm font-bold text-[#14265B] hover:underline decoration-[#EF863E]"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    <p className="truncate text-sm font-bold text-[#14265B]">
                      {item.title}
                    </p>
                  )}
                  <p className="flex items-center gap-1.5 text-xs text-[#64748B]">
                    <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                    <span>
                      {formatDate(item.date)} · {item.meta}
                    </span>
                  </p>
                </div>
                {item.status && <StatusBadge status={item.status} />}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export interface QuickActionItem {
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: React.ReactNode;
}

export function QuickActions({
  title = "Quick Actions",
  actions,
}: {
  title?: string;
  actions: QuickActionItem[];
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2.5">
        {actions.map((action) =>
          action.href ? (
            <SecondaryButton key={action.label} size="sm" asChild>
              <Link href={action.href}>
                {action.icon}
                <span>{action.label}</span>
              </Link>
            </SecondaryButton>
          ) : (
            <SecondaryButton
              key={action.label}
              type="button"
              size="sm"
              onClick={action.onClick}
            >
              {action.icon}
              <span>{action.label}</span>
            </SecondaryButton>
          )
        )}
      </CardContent>
    </Card>
  );
}

export function ProgressRing({
  value,
  label,
  size = 96,
}: {
  value: number;
  label: string;
  size?: number;
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#E6EAF4"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#EF863E"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            fill="none"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-serif text-lg font-bold text-[#14265B] tabular-nums">
          {clamped}%
        </span>
      </div>
      <span className="text-xs font-bold text-[#64748B]">{label}</span>
    </div>
  );
}

export function MiniCalendar({
  highlightedDates = [],
  title = "Schedule Calendar",
}: {
  highlightedDates?: Date[];
  title?: string;
}) {
  const [selected, setSelected] = React.useState<Date | undefined>(new Date());

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-lg">
          <CalendarIcon className="h-4 w-4 text-[#EF863E]" />
          <span>{title}</span>
        </CardTitle>
        <CardDescription>Highlighted dates indicate scheduled items</CardDescription>
      </CardHeader>
      <CardContent className="flex justify-center">
        <Calendar
          mode="single"
          selected={selected}
          onSelect={setSelected}
          modifiers={{ highlighted: highlightedDates }}
          modifiersClassNames={{
            highlighted: "bg-[#FDEEE3] font-bold text-[#14265B]",
          }}
        />
      </CardContent>
    </Card>
  );
}

export function AnnouncementsList({
  announcements,
  title = "Announcements",
}: {
  announcements: Announcement[];
  title?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Megaphone className="h-4 w-4 text-[#EF863E]" />
          <span>{title}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {announcements.length === 0 ? (
          <EmptyState
            title="No announcements yet"
            description="Program and cohort updates will appear here."
          />
        ) : (
          <ul className="space-y-3">
            {announcements.map((item) => (
              <li
                key={item.id}
                className="rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-3.5 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-serif text-sm font-bold text-[#14265B]">
                    {item.title}
                  </p>
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {(item.audience || "all").replace(/_/g, " ")}
                  </Badge>
                </div>
                <p className="text-xs text-[#1E293B]">{item.body}</p>
                <p className="text-[11px] text-[#64748B]">
                  {formatDate(item.publishedAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
