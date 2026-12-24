"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const WORDS = ["Bad", "Not so good", "Okay", "Good", "Very good"];

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span role="img" aria-label={`${value} of 5 stars`} className={cn("inline-flex", className)}>
      {WORDS.map((word, i) => (
        <Star
          key={word}
          className={cn(
            "h-4 w-4",
            i < Math.round(value) ? "fill-[#EF863E] text-[#EF863E]" : "text-slate-400"
          )}
        />
      ))}
    </span>
  );
}

export function StarPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const name = React.useId();
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-semibold text-[#14265B] dark:text-slate-100">{label}</legend>
      <div className="flex items-center gap-1">
        {WORDS.map((word, i) => (
          <label
            key={word}
            className="cursor-pointer rounded-md p-1 focus-within:ring-2 focus-within:ring-[#EF863E]"
          >
            <input
              type="radio"
              name={name}
              value={i + 1}
              checked={value === i + 1}
              onChange={() => onChange(i + 1)}
              aria-label={`${i + 1} of 5: ${word}`}
              className="sr-only"
            />
            <Star
              className={cn(
                "h-7 w-7",
                i < value ? "fill-[#EF863E] text-[#EF863E]" : "text-slate-400"
              )}
            />
          </label>
        ))}
        <span className="ml-2 text-sm text-[#64748B] dark:text-slate-400">
          {WORDS[value - 1] ?? "Choose"}
        </span>
      </div>
    </fieldset>
  );
}
