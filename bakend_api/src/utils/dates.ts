/** Database times as ISO text, so they sort correctly and read the same in every time zone. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-30" becomes "30 Dec 2026", the way dates are written on the website. */
export function dayText(day: string): string {
  const [year, month, date] = day.slice(0, 10).split("-");
  const name = MONTHS[Number(month) - 1];
  return name ? `${Number(date)} ${name} ${year}` : day;
}

/** The moment a class starts. Classes are planned in Kigali time. */
export function classStart(day: string, startTime: string): number {
  return new Date(`${day.slice(0, 10)}T${startTime.slice(0, 5)}:00+02:00`).getTime();
}

export function toIsoText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value === null || value === undefined ? "" : String(value);
}
