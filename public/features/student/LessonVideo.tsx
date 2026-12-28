"use client";

import * as React from "react";
import { studyToolsApi } from "@/lib/api/study-tools-api";
import { clockTime, readPlayerTime, resumeAt, trackedEmbedUrl } from "@/lib/utils/video-progress";
import { useLanguage } from "@/lib/i18n/useLanguage";

const SAVE_EVERY_MS = 15_000;
const PLAYER_HOSTS = [
  "https://www.youtube.com",
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
];

/**
 * Plays a lesson video from where the student stopped, and remembers how far they get.
 * Give it `key={lessonId}`: the starting point is read once.
 */
export function LessonVideo({
  lessonId,
  title,
  kind,
  src,
  poster,
  captionsUrl,
  saved,
}: {
  lessonId: string;
  title: string;
  kind: "iframe" | "video";
  src: string;
  poster?: string | null;
  captionsUrl?: string | null;
  saved?: { positionSeconds: number; durationSeconds: number };
}) {
  const { t } = useLanguage();
  const [start, setStart] = React.useState(() =>
    resumeAt(saved?.positionSeconds ?? 0, saved?.durationSeconds ?? 0)
  );
  const [resumed, setResumed] = React.useState(start > 0);
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const now = React.useRef({ position: start, duration: saved?.durationSeconds ?? 0 });
  const lastSaved = React.useRef(start);

  const save = React.useCallback(() => {
    const position = Math.floor(now.current.position);
    if (Math.abs(position - lastSaved.current) < 5) return;
    lastSaved.current = position;
    // A position that is not saved only means the video starts a little earlier next time.
    void studyToolsApi
      .saveVideoPosition(lessonId, {
        positionSeconds: position,
        durationSeconds: Math.floor(now.current.duration),
      })
      .catch(() => undefined);
  }, [lessonId]);

  React.useEffect(() => {
    const timer = window.setInterval(save, SAVE_EVERY_MS);
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      save();
    };
  }, [save]);

  React.useEffect(() => {
    if (kind !== "iframe") return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || !PLAYER_HOSTS.includes(event.origin)) return;
      const time = readPlayerTime(event.data);
      if (time) now.current = { ...now.current, ...time };
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [kind]);

  /** Players only report their time to a page that asks. */
  const askForTime = () => {
    const frame = frameRef.current?.contentWindow;
    if (!frame) return;
    const { origin } = new URL(src);
    frame.postMessage(
      JSON.stringify(
        origin.includes("vimeo")
          ? { method: "addEventListener", value: "timeupdate" }
          : { event: "listening", id: lessonId, channel: "widget" }
      ),
      origin
    );
  };

  const startAgain = () => {
    setResumed(false);
    now.current.position = 0;
    if (videoRef.current) videoRef.current.currentTime = 0;
    else setStart(0);
  };

  return (
    <div className="space-y-2">
      <div className="aspect-video overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-700">
        {kind === "iframe" ? (
          <iframe
            ref={frameRef}
            src={trackedEmbedUrl(src, start, window.location.origin)}
            title={title}
            onLoad={askForTime}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <video
            ref={videoRef}
            playsInline
            src={src}
            poster={poster ?? undefined}
            controls
            onLoadedMetadata={(e) => {
              now.current.duration = e.currentTarget.duration || 0;
              if (start > 0) e.currentTarget.currentTime = start;
            }}
            onTimeUpdate={(e) => {
              now.current.position = e.currentTarget.currentTime;
            }}
            onPause={save}
            className="h-full w-full"
          >
            {captionsUrl && <track kind="captions" src={captionsUrl} srcLang="en" label={t("English")} />}
          </video>
        )}
      </div>
      {resumed && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-[#64748B] dark:text-slate-400">
          {t("Continues at")}{" "}{clockTime(start)}{t(", where you stopped.")}
          <button
            type="button"
            onClick={startAgain}
            className="min-h-9 font-semibold text-[#C26227] underline dark:text-[#EF863E]"
          >
            {t("Start from the beginning")}
          </button>
        </p>
      )}
    </div>
  );
}
