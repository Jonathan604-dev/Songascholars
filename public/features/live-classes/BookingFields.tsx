"use client";

import { FormField } from "@/components/forms/FormField";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export interface BookingValue {
  bookingOpen: boolean;
  /** As typed. Empty means no limit. */
  seats: string;
}

export const NO_BOOKING: BookingValue = { bookingOpen: false, seats: "" };

/** Seats as a number, null for no limit, or undefined when the text is not a valid number. */
export function parseSeats(text: string): number | null | undefined {
  if (!text.trim()) return null;
  const seats = Number(text);
  return Number.isInteger(seats) && seats >= 1 && seats <= 5000 ? seats : undefined;
}

export function BookingFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: BookingValue;
  onChange: (value: BookingValue) => void;
}) {
  return (
    <div className="space-y-3">
      <label
        htmlFor={`${idPrefix}-booking`}
        className="flex items-center gap-3 text-sm font-semibold text-[#14265B] dark:text-slate-100"
      >
        <Switch
          id={`${idPrefix}-booking`}
          checked={value.bookingOpen}
          onCheckedChange={(bookingOpen) => onChange({ ...value, bookingOpen })}
        />
        Students must book a place
      </label>
      {value.bookingOpen && (
        <FormField id={`${idPrefix}-seats`} label="Number of places (leave empty for no limit)">
          <Input
            id={`${idPrefix}-seats`}
            type="number"
            min={1}
            max={5000}
            value={value.seats}
            onChange={(e) => onChange({ ...value, seats: e.target.value })}
          />
        </FormField>
      )}
    </div>
  );
}
