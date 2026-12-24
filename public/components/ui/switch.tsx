"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils/cn";

export const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      "peer relative inline-flex h-6 w-11 after:absolute after:-inset-2.5 after:content-[''] shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-[#CBD5E1] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF863E] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[#14265B] dark:data-[state=checked]:bg-[#EF863E]",
      className
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb className="pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0" />
  </SwitchPrimitive.Root>
));
Switch.displayName = SwitchPrimitive.Root.displayName;
