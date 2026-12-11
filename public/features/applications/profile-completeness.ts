import { calculateAge } from "@/lib/utils/formatters";
import type { User } from "@/types";

export function computeProfileCompleteness(user: User | null): {
  percent: number;
  missing: string[];
} {
  if (!user) return { percent: 0, missing: [] };
  const checks: { label: string; ok: boolean }[] = [
    { label: "First & last name", ok: Boolean(user.firstName && user.lastName) },
    { label: "Phone number", ok: Boolean(user.phone) },
    { label: "Country", ok: Boolean(user.country) },
    { label: "Date of birth", ok: Boolean(user.dateOfBirth) },
    { label: "Education level", ok: Boolean(user.educationLevel) },
    { label: "School / institution", ok: Boolean(user.schoolOrInstitution) },
  ];
  const age = calculateAge(user.dateOfBirth);
  if (age !== null && age >= 15 && age <= 17) {
    checks.push({
      label: "Parent/guardian consent",
      ok: Boolean(user.guardian?.consentGiven),
    });
  }
  const done = checks.filter((c) => c.ok).length;
  return {
    percent: Math.round((done / checks.length) * 100),
    missing: checks.filter((c) => !c.ok).map((c) => c.label),
  };
}
