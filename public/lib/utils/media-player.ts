/** Decides how a lesson link is shown: embedded player, video file or plain link. */
export function resolveMediaPlayer(url: string | null): {
  kind: "iframe" | "video" | "link" | "none";
  src: string;
} {
  if (!url) return { kind: "none", src: "" };
  const trimmed = url.trim();
  if (!trimmed) return { kind: "none", src: "" };
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("youtube.com")) {
      const vid = parsed.searchParams.get("v");
      if (vid) return { kind: "iframe", src: `https://www.youtube.com/embed/${vid}` };
      if (parsed.pathname.startsWith("/embed/")) {
        return { kind: "iframe", src: trimmed };
      }
    }
    if (host === "youtu.be") {
      const vid = parsed.pathname.replace(/^\/+/, "");
      if (vid) return { kind: "iframe", src: `https://www.youtube.com/embed/${vid}` };
    }
    if (host.includes("vimeo.com")) {
      const id = parsed.pathname.split("/").filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) {
        return { kind: "iframe", src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (
      /\.(mp4|webm|ogv|ogg)(\?.*)?$/i.test(parsed.pathname) ||
      trimmed.includes("/public_media/")
    ) {
      return { kind: "video", src: trimmed };
    }
    return { kind: "link", src: trimmed };
  } catch {
    return { kind: "none", src: "" };
  }
}
