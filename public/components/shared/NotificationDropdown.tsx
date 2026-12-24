"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import type { Notification } from "@/types";

export interface NotificationDropdownProps {
  notifications: Notification[];
  loading?: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  viewAllHref?: string;
  tone?: "light" | "dark";
}

export function NotificationDropdown({
  notifications,
  loading = false,
  onMarkRead,
  onMarkAllRead,
  viewAllHref,
  tone = "light",
}: NotificationDropdownProps) {
  const router = useRouter();
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`Notifications (${unreadCount} unread)`}
          className={cn(
            "relative",
            tone === "dark" &&
              "border-white/30 bg-white/15 text-white hover:bg-white/25 hover:text-white"
          )}
        >
          <Bell
            className={cn(
              "h-4 w-4",
              tone === "dark" ? "text-white" : "text-[#14265B]"
            )}
          />
          {unreadCount > 0 && (
            <span
              className={cn(
                "absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold",
                tone === "dark"
                  ? "bg-[#14265B] text-white ring-2 ring-white/80"
                  : "bg-[#EF863E] text-[#14265B]"
              )}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
          <span className="font-serif text-sm font-bold text-[#14265B]">
            Notifications
          </span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#14265B] hover:underline decoration-[#EF863E] cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>
        <ScrollArea className="max-h-72">
          {loading ? (
            <div className="space-y-3 p-4" aria-busy="true">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : notifications.length === 0 ? (
            <p className="p-6 text-center text-sm text-[#64748B]">
              No notifications yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E7EB]">
              {notifications.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead(item.id);
                      if (item.link) {
                        router.push(item.link);
                      }
                    }}
                    className={cn(
                      "w-full px-4 py-3 text-left transition-colors hover:bg-[#F5F6FA] cursor-pointer",
                      !item.read && "bg-[#E6EAF4]/50"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#14265B]">
                        {item.title}
                      </span>
                      {!item.read && (
                        <span
                          aria-label="Unread"
                          className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#EF863E]"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#64748B]">
                      {item.body}
                    </p>
                    <span className="mt-1 block text-[11px] text-[#64748B]">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
        {viewAllHref && (
          <div className="border-t border-[#E5E7EB] p-2 text-center">
            <Link
              href={viewAllHref}
              className="text-xs font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
            >
              View all notifications
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
