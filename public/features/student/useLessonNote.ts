"use client";

import * as React from "react";
import { liveLearningApi } from "@/lib/api/live-services";
import { useChanged } from "@/lib/hooks/useChanged";

const SAVE_DELAY_MS = 900;

export type NoteStatus = "idle" | "saving" | "saved" | "failed";

/** One learner's note per lesson. Saves by itself, and never drops text when the lesson changes. */
export function useLessonNote(lessonId: string | null, savedNote: string) {
  // What was typed in this visit is newer than the copy loaded with the page.
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  // The same texts, readable from a timer or while the page is closing.
  const typed = React.useRef(new Map<string, string>());
  const waiting = React.useRef<{ id: string; timer: number } | null>(null);
  const currentId = React.useRef(lessonId);
  const [status, setStatus] = React.useState<NoteStatus>("idle");
  const note = lessonId ? (drafts[lessonId] ?? savedNote) : "";

  const send = React.useCallback(async (id: string) => {
    const text = typed.current.get(id);
    if (text === undefined) return true;
    if (currentId.current === id) setStatus("saving");
    let ok = true;
    try {
      await liveLearningApi.saveLessonNote(id, text);
    } catch {
      ok = false;
    }
    // Typing went on while saving: the next save will set the status.
    if (currentId.current === id && typed.current.get(id) === text) {
      setStatus(ok ? "saved" : "failed");
    }
    return ok;
  }, []);

  const flush = React.useCallback(() => {
    const next = waiting.current;
    if (!next) return;
    window.clearTimeout(next.timer);
    waiting.current = null;
    void send(next.id);
  }, [send]);

  if (useChanged(lessonId)) setStatus("idle");
  React.useEffect(() => {
    currentId.current = lessonId;
    return flush;
  }, [lessonId, flush]);

  const change = (text: string) => {
    if (!lessonId) return;
    typed.current.set(lessonId, text);
    setDrafts((all) => ({ ...all, [lessonId]: text }));
    if (waiting.current) window.clearTimeout(waiting.current.timer);
    waiting.current = {
      id: lessonId,
      timer: window.setTimeout(() => {
        waiting.current = null;
        void send(lessonId);
      }, SAVE_DELAY_MS),
    };
    setStatus("saving");
  };

  const saveNow = async (): Promise<boolean> => {
    if (!lessonId) return true;
    if (waiting.current) window.clearTimeout(waiting.current.timer);
    waiting.current = null;
    return send(lessonId);
  };

  return { note, status, change, saveNow };
}
