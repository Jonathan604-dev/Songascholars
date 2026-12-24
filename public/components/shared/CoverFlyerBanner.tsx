"use client";

import * as React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils/cn";

export const DEFAULT_COVER_FLYER = "/images/placeholder-program.svg";

export interface CoverFlyerBannerProps {
  src?: string | null;
  alt: string;
  size?: "thumb" | "card" | "modal" | "hero";
  className?: string;
  topLeftSlot?: React.ReactNode;
  topRightSlot?: React.ReactNode;
}

const SIZE_CLASSES: Record<
  NonNullable<CoverFlyerBannerProps["size"]>,
  string
> = {
  thumb: "h-28 w-full rounded-[8px]",
  card: "h-44 w-full",
  modal: "h-52 w-full rounded-[12px]",
  hero: "h-64 sm:h-80 w-full rounded-[16px]",
};

/**
 * Shared top flyer / cover image banner used across events, courses,
 * opportunities, and news cards and detail views.
 */
export function CoverFlyerBanner({
  src,
  alt,
  size = "card",
  className,
  topLeftSlot,
  topRightSlot,
}: CoverFlyerBannerProps) {
  const normalizedSrc = src?.trim() ? src.trim() : DEFAULT_COVER_FLYER;
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const resolvedSrc =
    failedSrc === normalizedSrc ? DEFAULT_COVER_FLYER : normalizedSrc;

  return (
    <div
      className={cn(
        "relative overflow-hidden bg-[#14265B]",
        SIZE_CLASSES[size],
        className
      )}
    >
      <Image
        src={resolvedSrc}
        alt={alt}
        fill
        unoptimized
        decoding="async"
        onError={() => {
          if (resolvedSrc !== DEFAULT_COVER_FLYER) {
            setFailedSrc(normalizedSrc);
          }
        }}
        className="object-cover"
      />
      {topLeftSlot && (
        <div className="absolute top-3 left-3 z-10">{topLeftSlot}</div>
      )}
      {topRightSlot && (
        <div className="absolute top-3 right-3 z-10">{topRightSlot}</div>
      )}
    </div>
  );
}
