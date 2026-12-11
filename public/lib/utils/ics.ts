import type { Event } from "@/types";

function toIcsDateTime(dateStr: string, timeStr: string): string {
  const cleanDate = dateStr.replace(/-/g, "");
  const [hh = "09", mm = "00"] = timeStr.split(":");
  return `${cleanDate}T${hh.padStart(2, "0")}${mm.padStart(2, "0")}00`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

export function buildEventIcsContent(event: Event): string {
  const dtStart = toIcsDateTime(event.date, event.startTime);
  const dtEnd = toIcsDateTime(event.date, event.endTime);
  const dtStamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Songa Scholars Foundation//Demo Calendar//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.id}@songascholars.demo`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Africa/Kigali:${dtStart}`,
    `DTEND;TZID=Africa/Kigali:${dtEnd}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    `LOCATION:${escapeIcsText(event.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function downloadEventIcs(event: Event): void {
  if (typeof window === "undefined") return;
  const content = buildEventIcsContent(event);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${event.slug}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
