import * as React from "react";
import { cn } from "@/lib/utils/cn";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      "flex h-10 w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#1E293B] placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF863E] disabled:cursor-not-allowed disabled:bg-[#F5F6FA] disabled:opacity-60",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";
