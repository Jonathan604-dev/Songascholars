import { formatInTimeZone } from "date-fns-tz";
import { differenceInYears, isValid, parseISO } from "date-fns";
import { brandConfig } from "@/lib/config/brand.config";

const KIGALI_TZ = brandConfig.timezone;

function toDate(value: string | Date): Date | null {
  if (value instanceof Date) {
    return isValid(value) ? value : null;
  }
  const parsed = parseISO(value);
  if (isValid(parsed)) return parsed;
  const fallback = new Date(value);
  return isValid(fallback) ? fallback : null;
}

/** The last second of a day picked in a date field ("2027-03-12"), in Kigali (UTC+2 all year). */
export function endOfDayIso(day: string): string {
  return new Date(`${day}T23:59:59+02:00`).toISOString();
}

/**
 * Formats a date in Africa/Kigali as "12 Mar 2027".
 */
export function formatDate(value: string | Date | undefined | null): string {
  if (!value) return "—";
  const date = toDate(value);
  if (!date) return "—";
  return formatInTimeZone(date, KIGALI_TZ, "dd MMM yyyy");
}

/**
 * Formats a date-time in Africa/Kigali (24-hour) as "12 Mar 2027, 14:00".
 */
export function formatDateTime(value: string | Date | undefined | null): string {
  if (!value) return "—";
  const date = toDate(value);
  if (!date) return "—";
  return formatInTimeZone(date, KIGALI_TZ, "dd MMM yyyy, HH:mm");
}

/**
 * Formats Rwandan Francs without decimals: "RWF 25,000".
 */
function tidyWord(word: string): string {
  // Already written like a name (Aline, McDonald), or initials (JP).
  if (/^\p{Lu}[\p{Ll}]+(\p{Lu}\p{Ll}+)*$/u.test(word) || /^\p{Lu}{1,2}\.?$/u.test(word)) return word;
  return word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase();
}

/** A person's name with normal capitals for display: "mukESHIMANA aline" becomes "Mukeshimana Aline". */
export function formatPersonName(...parts: (string | null | undefined)[]): string {
  return parts
    .filter(Boolean)
    .join(" ")
    .trim()
    .split(/(\s+|-|'|’)/)
    .map((part) => (/\p{L}/u.test(part) ? tidyWord(part) : part))
    .join("")
    .replace(/\s+/g, " ");
}

export function formatRwf(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) {
    return "RWF 0";
  }
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));
  return rounded < 0 ? `-RWF ${formatted}` : `RWF ${formatted}`;
}

/**
 * Formats a phone number cleanly while preserving international prefix.
 */
export function formatPhone(phone: string | undefined | null): string {
  if (!phone) return "—";
  const cleaned = phone.trim();
  const digits = cleaned.replace(/[^\d+]/g, "");
  if (digits.startsWith("+250") && digits.length === 13) {
    return `+250 ${digits.slice(4, 7)} ${digits.slice(7, 10)} ${digits.slice(10)}`;
  }
  return cleaned;
}

/**
 * Calculates age in completed years from an ISO date of birth string.
 */
export function calculateAge(
  dateOfBirth: string | Date | undefined | null,
  referenceDate: Date = new Date()
): number | null {
  if (!dateOfBirth) return null;
  const dob = toDate(dateOfBirth);
  if (!dob) return null;
  const age = differenceInYears(referenceDate, dob);
  return age >= 0 ? age : null;
}

/**
 * Generates an application reference like "SSF-2027-0001".
 */
export function generateReference(sequence: number, year?: number): string {
  const targetYear = year ?? new Date().getFullYear();
  const padded = String(Math.max(1, sequence)).padStart(4, "0");
  return `SSF-${targetYear}-${padded}`;
}

/**
 * Converts a string into a URL-safe slug.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Formats file size bytes into readable KB/MB strings.
 */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / Math.pow(1024, index);
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

/**
 * Counts words in a string for motivation statement limits.
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/** The date (yyyy-MM-dd) that a saved moment falls on in Kigali, for a date field. */
export function toKigaliDateInput(value: string | Date | undefined | null): string {
  const date = value ? toDate(value) : null;
  return date ? formatInTimeZone(date, KIGALI_TZ, "yyyy-MM-dd") : "";
}

/** The same for a date-and-time field (yyyy-MM-ddTHH:mm). */
export function toKigaliDateTimeInput(value: string | Date): string {
  const date = toDate(value);
  return date ? formatInTimeZone(date, KIGALI_TZ, "yyyy-MM-dd'T'HH:mm") : "";
}

/** Reads a date-and-time field as Kigali time, ready to save. */
export function kigaliDateTimeToIso(value: string): string {
  return new Date(`${value.slice(0, 16)}:00+02:00`).toISOString();
}

/** The last second of a chosen yyyy-MM-dd day in Kigali (UTC+2 all year), ready to save. */
export function kigaliEndOfDayIso(day: string): string {
  return new Date(`${day}T23:59:59+02:00`).toISOString();
}
