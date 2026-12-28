/** Shorter than this, starting again is easier than explaining where the video continues. */
const MIN_RESUME_SECONDS = 10;
const END_SECONDS = 15;

/** Where to start a video again. A video that was almost finished starts from the beginning. */
export function resumeAt(position: number, duration: number): number {
  if (position < MIN_RESUME_SECONDS) return 0;
  if (duration > 0 && position > duration - END_SECONDS) return 0;
  return Math.floor(position);
}

export function clockTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** Address of an embedded player that starts at `start` and reports how far it is. */
export function trackedEmbedUrl(src: string, start: number, origin: string): string {
  const url = new URL(src);
  if (url.hostname.endsWith("youtube.com")) {
    url.searchParams.set("enablejsapi", "1");
    url.searchParams.set("origin", origin);
    if (start > 0) url.searchParams.set("start", String(start));
  } else if (start > 0) {
    url.hash = `t=${start}s`;
  }
  return url.toString();
}

/** Reads the time from a message that a YouTube or Vimeo player sent, or null for other messages. */
export function readPlayerTime(data: unknown): { position?: number; duration?: number } | null {
  let message: Record<string, unknown>;
  try {
    message = typeof data === "string" ? JSON.parse(data) : (data as Record<string, unknown>);
  } catch {
    return null;
  }
  if (!message || typeof message !== "object") return null;
  const info = (message.info ?? message.data) as Record<string, unknown> | null | undefined;
  if (!info || typeof info !== "object") return null;
  const position = info.currentTime ?? info.seconds;
  const duration = info.duration;
  if (typeof position !== "number" && typeof duration !== "number") return null;
  return {
    ...(typeof position === "number" ? { position } : {}),
    ...(typeof duration === "number" && duration > 0 ? { duration } : {}),
  };
}
