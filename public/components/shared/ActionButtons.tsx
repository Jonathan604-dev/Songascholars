"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export interface ActionButtonProps extends ButtonProps {
  loading?: boolean;
  icon?: React.ReactNode;
}

export const PrimaryButton = React.forwardRef<
  HTMLButtonElement,
  ActionButtonProps
>(({ children, loading, icon, disabled, className, asChild, ...props }, ref) => {
  if (asChild) {
    return (
      <Button
        ref={ref}
        variant="default"
        asChild
        className={cn("font-bold", className)}
        {...props}
      >
        {children}
      </Button>
    );
  }

  return (
    <Button
      ref={ref}
      variant="default"
      disabled={disabled || loading}
      className={cn("font-bold", className)}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        icon
      )}
      <span className="inline-flex items-center justify-center gap-2">{children}</span>
    </Button>
  );
});
PrimaryButton.displayName = "PrimaryButton";

export interface SecondaryButtonProps extends ActionButtonProps {
  tone?: "dark" | "light";
}

export const SecondaryButton = React.forwardRef<
  HTMLButtonElement,
  SecondaryButtonProps
>(
  (
    {
      children,
      loading,
      icon,
      tone = "dark",
      disabled,
      className,
      asChild,
      ...props
    },
    ref
  ) => {
    const variant = tone === "light" ? "secondaryLight" : "secondary";

    if (asChild) {
      return (
        <Button
          ref={ref}
          variant={variant}
          asChild
          className={cn("font-bold", className)}
          {...props}
        >
          {children}
        </Button>
      );
    }

    return (
      <Button
        ref={ref}
        variant={variant}
        disabled={disabled || loading}
        className={cn("font-bold", className)}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          icon
        )}
        <span className="inline-flex items-center justify-center gap-2">{children}</span>
      </Button>
    );
  }
);
SecondaryButton.displayName = "SecondaryButton";
