"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";

export function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
  colorClass: string;
} {
  let score = 0;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) {
    return { score, label: "Weak", colorClass: "bg-[#B91C1C]" };
  }
  if (score <= 4) {
    return { score, label: "Moderate", colorClass: "bg-[#B45309]" };
  }
  return { score, label: "Strong", colorClass: "bg-[#15803D]" };
}

export interface PasswordInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  showStrengthMeter?: boolean;
}

export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  PasswordInputProps
>(({ showStrengthMeter = false, value, className, ...props }, ref) => {
  const [visible, setVisible] = React.useState(false);
  const strValue = typeof value === "string" ? value : "";
  const strength = evaluatePasswordStrength(strValue);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? "text" : "password"}
          value={value}
          className={cn("pr-10", className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute top-1/2 right-1 -translate-y-1/2 rounded-[6px] inline-flex h-9 w-9 items-center justify-center pointer-coarse:min-h-9 text-[#64748B] hover:bg-[#F5F6FA] hover:text-[#14265B] cursor-pointer"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {showStrengthMeter && strValue.length > 0 && (
        <div className="space-y-1">
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-colors",
                  idx <= strength.score ? strength.colorClass : "bg-[#E5E7EB]"
                )}
              />
            ))}
          </div>
          <p className="text-xs text-[#64748B]">
            Password strength:{" "}
            <strong className="text-[#14265B]">{strength.label}</strong> (min 10
            chars, upper, lower, number, symbol)
          </p>
        </div>
      )}
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";
