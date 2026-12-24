"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";
import { siteConfig } from "@/lib/config/site.config";
import { cn } from "@/lib/utils/cn";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface BreadcrumbsProps {
  items?: BreadcrumbItem[];
  className?: string;
}

const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatSegment(segment: string): string {
  // Record ids mean nothing to readers
  if (RECORD_ID.test(segment)) return "Details";
  return segment
    .replace(/-/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .replace(/\bAi\b/g, "AI");
}

export function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  const pathname = usePathname() || "/";

  const resolvedItems: BreadcrumbItem[] = items ?? (() => {
    const segments = pathname.split("/").filter(Boolean);
    const list: BreadcrumbItem[] = [{ label: "Home", href: "/" }];
    let current = "";
    segments.forEach((seg, idx) => {
      current += `/${seg}`;
      const isLast = idx === segments.length - 1;
      const label = siteConfig.routeLabels[current] ?? formatSegment(seg);
      list.push({
        label,
        href: isLast ? undefined : current,
      });
    });
    return list;
  })();

  if (resolvedItems.length <= 1) return null;

  return (
    <nav aria-label="Breadcrumb" className={cn("mb-3", className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-[#64748B]">
        {resolvedItems.map((item, idx) => {
          const isLast = idx === resolvedItems.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && (
                <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
              )}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="inline-flex items-center gap-1 font-medium text-[#14265B] hover:underline decoration-[#EF863E] underline-offset-4"
                >
                  {idx === 0 && <Home className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{item.label}</span>
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={cn(isLast ? "font-bold text-[#14265B]" : "")}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
