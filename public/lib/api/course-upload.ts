// Uploads a course file (video, image, captions, PDF, Office document, zip…)
// to storage through the API's presign → PUT → confirm flow, and returns a URL
// learners can open (served by the API, which redirects to a signed link).
import { apiFetch } from "./client";

const EXTENSION_MIME: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  vtt: "text/vtt",
  srt: "application/x-subrip",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
  txt: "text/plain",
  csv: "text/csv",
  md: "text/markdown",
};

/** File types the server accepts for course files (used for <input accept>). */
export const COURSE_FILE_ACCEPT = Object.keys(EXTENSION_MIME)
  .map((ext) => `.${ext}`)
  .join(",");

const LIMIT_MB = { video: 250, image: 5, other: 50 };

export function courseFileMimeType(file: File): string {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byExt = EXTENSION_MIME[ext];
  // Browsers report some types inconsistently (e.g. .srt, .md, .zip on Windows)
  if (byExt && (!file.type || file.type === "application/octet-stream" || ext === "srt" || ext === "zip")) {
    return byExt;
  }
  return file.type || byExt || "application/octet-stream";
}

export interface UploadedCourseFile {
  mediaId: string;
  url: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
}

export interface UploadProgress {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  /** Seconds until the transfer finishes, once the speed is known */
  secondsLeft: number | null;
}

function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? mb.toFixed(0) : mb.toFixed(1);
}

/** e.g. "42% · 21 of 50 MB · about 12 s left" */
export function describeUploadProgress(p: UploadProgress): string {
  const parts = [`${p.percent}%`];
  if (p.totalBytes > 0) parts.push(`${formatMb(p.loadedBytes)} of ${formatMb(p.totalBytes)} MB`);
  if (p.secondsLeft !== null && p.percent < 95) {
    const s = Math.max(1, Math.round(p.secondsLeft));
    parts.push(s >= 90 ? `about ${Math.round(s / 60)} min left` : `about ${s} s left`);
  } else if (p.percent >= 95) {
    parts.push("finishing…");
  }
  return parts.join(" · ");
}

export class UploadCancelledError extends Error {
  constructor() {
    super("Upload cancelled.");
    this.name = "UploadCancelledError";
  }
}

export async function uploadCourseFile(
  file: File,
  options: {
    category: string;
    alt?: string;
    onProgress?: (percent: number, detail: UploadProgress) => void;
    /** Abort the transfer (e.g. a Cancel button) */
    signal?: AbortSignal;
  }
): Promise<UploadedCourseFile> {
  if (options.signal?.aborted) throw new UploadCancelledError();
  const report = (percent: number, loadedBytes = 0, secondsLeft: number | null = null) =>
    options.onProgress?.(percent, { percent, loadedBytes, totalBytes: file.size, secondsLeft });
  const mimeType = courseFileMimeType(file);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!Object.values(EXTENSION_MIME).includes(mimeType)) {
    throw new Error(
      `"${file.name}" is not a supported file type${ext ? ` (.${ext})` : ""}. Use video (MP4, MOV, WebM), images, PDF, Word, PowerPoint, Excel, ZIP, text or captions (VTT/SRT).`
    );
  }
  const kind = mimeType.startsWith("video/") ? "video" : mimeType.startsWith("image/") ? "image" : "other";
  if (file.size > LIMIT_MB[kind] * 1024 * 1024) {
    throw new Error(`"${file.name}" is larger than ${LIMIT_MB[kind]} MB.`);
  }
  if (file.size === 0) throw new Error(`"${file.name}" is empty.`);

  // Images must carry alt text; describe them from the course context + file name
  const readableName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  const categoryLabel = options.category.replace(/_/g, " ");
  const alt = (
    options.alt?.trim() ||
    (kind === "image" ? `${categoryLabel}: ${readableName || "course image"}` : "")
  ).slice(0, 500);

  report(2);
  const presigned = await apiFetch<{ recordId: string; uploadUrl: string; publicUrl?: string }>(
    "/media/presign-upload",
    {
      method: "POST",
      body: {
        purpose: "public_media",
        fileName: file.name.slice(0, 255),
        mimeType,
        sizeBytes: file.size,
        category: options.category,
        ...(alt ? { alt } : {}),
      },
    }
  );

  if (options.signal?.aborted) throw new UploadCancelledError();
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", presigned.uploadUrl, true);
    xhr.setRequestHeader("Content-Type", mimeType);
    const startedAt = Date.now();
    xhr.upload.onprogress = (evt) => {
      if (!evt.lengthComputable) return;
      const elapsed = (Date.now() - startedAt) / 1000;
      const rate = elapsed > 1.5 && evt.loaded > 0 ? evt.loaded / elapsed : 0;
      report(
        Math.min(97, 2 + Math.round((evt.loaded / evt.total) * 95)),
        evt.loaded,
        rate > 0 ? (evt.total - evt.loaded) / rate : null
      );
    };
    const onAbort = () => xhr.abort();
    options.signal?.addEventListener("abort", onAbort, { once: true });
    xhr.onabort = () => reject(new UploadCancelledError());
    xhr.onloadend = () => options.signal?.removeEventListener("abort", onAbort);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Storage rejected the upload (HTTP ${xhr.status}).`));
    xhr.onerror = () =>
      reject(new Error("Network error while uploading. Check your connection and try again."));
    xhr.send(file);
  });

  const confirmed = await apiFetch<{ url?: string }>("/media/confirm-upload", {
    method: "POST",
    body: { purpose: "public_media", recordId: presigned.recordId },
  });
  report(100, file.size, 0);

  return {
    mediaId: presigned.recordId,
    url: confirmed.url || presigned.publicUrl || "",
    fileName: file.name,
    sizeBytes: file.size,
    mimeType,
  };
}
