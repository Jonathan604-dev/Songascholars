"use client";

import * as React from "react";
import { Check, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterDropdownProps {
  label: string;
  options: FilterOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  className?: string;
}

export function FilterDropdown({
  label,
  options,
  selected,
  onChange,
  multiple = true,
  className,
}: FilterDropdownProps) {
  const [open, setOpen] = React.useState(false);

  const toggle = (value: string) => {
    if (!multiple) {
      onChange(selected.includes(value) ? [] : [value]);
      setOpen(false);
      return;
    }
    if (selected.includes(value)) {
      onChange(selected.filter((v) => v !== value));
    } else {
      onChange([...selected, value]);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn("gap-2", className)}
        >
          <Filter className="h-3.5 w-3.5 text-[#14265B]" aria-hidden="true" />
          <span>{label}</span>
          {selected.length > 0 && (
            <Badge variant="orange" className="px-1.5 py-0 text-[11px]">
              {selected.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-2">
        <div className="mb-1 flex items-center justify-between px-2 py-1">
          <span className="text-xs font-bold text-[#14265B]">{label}</span>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-xs font-bold text-[#D9702A] hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        <div className="max-h-56 space-y-0.5 overflow-y-auto">
          {options.map((option) => {
            const isSelected = selected.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => toggle(option.value)}
                className={cn(
                  "flex w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-[#E6EAF4] cursor-pointer",
                  isSelected && "bg-[#E6EAF4] font-bold text-[#14265B]"
                )}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex h-4 w-4 items-center justify-center rounded-[4px] border border-[#14265B]",
                      isSelected ? "bg-[#14265B] text-white" : "bg-white"
                    )}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </span>
                  <span>{option.label}</span>
                </span>
                {option.count !== undefined && (
                  <span className="text-xs text-[#64748B] tabular-nums">
                    {option.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
