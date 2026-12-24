/** Database times as ISO text, so they sort correctly and read the same in every time zone. */
export function toIsoText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value === null || value === undefined ? "" : String(value);
}
