"use client";

import * as React from "react";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { mapLiveApplication } from "./live-application-adapter";
import type { Application } from "@/types";

type ApplicationRecord = Pick<Application, "documents" | "reviewNotes">;

const EMPTY: ApplicationRecord = { documents: [], reviewNotes: [] };

/**
 * Documents and review notes of one application. The staff workspace lists
 * applications without them, so the review pages load them here.
 */
export function useApplicationRecord(
  applicationId: string | undefined,
  userId: string | undefined,
  /** Changes when the application changes, so the record is read again. */
  version?: string
) {
  const [record, setRecord] = React.useState<ApplicationRecord>(EMPTY);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [reloads, setReloads] = React.useState(0);

  React.useEffect(() => {
    if (!applicationId || !userId) return;
    let cancelled = false;
    liveApplicationsApi
      .getById(applicationId, userId)
      .then((row) => {
        if (cancelled) return;
        const { documents, reviewNotes } = mapLiveApplication(row);
        setRecord({ documents, reviewNotes });
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [applicationId, userId, version, reloads]);

  const reload = React.useCallback(() => setReloads((n) => n + 1), []);
  return { ...record, status, reload };
}
