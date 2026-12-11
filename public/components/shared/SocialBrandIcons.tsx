import * as React from "react";
import { cn } from "@/lib/utils/cn";

export function LinkedInLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("h-4 w-4 shrink-0", className)}
    >
      <rect width="24" height="24" rx="5" fill="#0A66C2" />
      <path
        fill="#FFFFFF"
        d="M7.65 9.75H5.1v8.15h2.55V9.75zM6.38 5.68a1.48 1.48 0 1 0 0 2.96 1.48 1.48 0 0 0 0-2.96zM18.9 13.06c0-2.22-1.18-3.51-3.13-3.51-1.36 0-2.12.75-2.48 1.32v-1.12h-2.54c.03.72 0 8.15 0 8.15h2.54v-4.55c0-.24.02-.49.09-.66.19-.49.64-1 1.39-1 .98 0 1.37.75 1.37 1.85v4.36H18.9v-4.84z"
      />
    </svg>
  );
}

export function InstagramLogo({ className }: { className?: string }) {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("h-4 w-4 shrink-0", className)}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F58529" />
          <stop offset="35%" stopColor="#DD2A7B" />
          <stop offset="70%" stopColor="#8134AF" />
          <stop offset="100%" stopColor="#515BD4" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill={`url(#${gradId})`} />
      <rect
        x="5.5"
        y="5.5"
        width="13"
        height="13"
        rx="3.75"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.75"
      />
      <circle
        cx="12"
        cy="12"
        r="3.1"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.75"
      />
      <circle cx="16.2" cy="7.8" r="1.05" fill="#FFFFFF" />
    </svg>
  );
}
