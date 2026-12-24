"use client";

import * as React from "react";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { siteConfig } from "@/lib/config/site.config";
import type { Application, RoleKey } from "@/types";

export interface ReviewDocument {
  id: string;
  name: string;
  category: string;
  sizeBytes: number;
}

export interface ReviewNoteItem {
  id: string;
  authorRole: RoleKey;
  note: string;
  visibleToApplicant: boolean;
  createdAt: string;
}

interface LiveReviewResponse {
  reviewNotes?: Array<{
    id: string;
    author_role: RoleKey;
    note: string;
    visible_to_applicant?: boolean;
    created_at: string;
  }>;
  documents?: Array<{
    id: string;
    file_name: string;
    category: string;
    size_bytes: number | string;
  }>;
}

interface ReviewDetails {
  documents: ReviewDocument[];
  reviewNotes: ReviewNoteItem[];
}

/**
 * The staff workspace lists applications without their documents or review
 * notes, so the review page loads those for the one application being read.
 */
export function useApplicationReviewDetails(
  application: Application | undefined,
  userId: string | undefined
) {
  const applicationId = application?.id;
  const updatedAt = application?.updatedAt;
  const [live, setLive] = React.useState<
    (ReviewDetails & { applicationId: string }) | null
  >(null);
  const [version, setVersion] = React.useState(0);
  const reload = React.useCallback(() => setVersion((v) => v + 1), []);
  const [failedId, setFailedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (siteConfig.demoMode || !applicationId || !userId) return;
    let cancelled = false;
    liveApplicationsApi
      .getById<LiveReviewResponse>(applicationId, userId)
      .then((res) => {
        if (cancelled) return;
        setFailedId(null);
        setLive({
          applicationId,
          documents: (res.documents ?? []).map((d) => ({
            id: d.id,
            name: d.file_name,
            category: d.category,
            sizeBytes: Number(d.size_bytes) || 0,
          })),
          reviewNotes: (res.reviewNotes ?? []).map((n) => ({
            id: n.id,
            authorRole: n.author_role,
            note: n.note,
            visibleToApplicant: n.visible_to_applicant === true,
            createdAt: n.created_at,
          })),
        });
      })
      .catch(() => {
        if (!cancelled) setFailedId(applicationId);
      });
    return () => {
      cancelled = true;
    };
  }, [applicationId, updatedAt, userId, version]);

  if (siteConfig.demoMode) {
    return {
      documents: application?.documents ?? [],
      reviewNotes: application?.reviewNotes ?? [],
      loading: false,
      failed: false,
      reload,
    };
  }
  const ready = live !== null && live.applicationId === applicationId;
  const failed = failedId !== null && failedId === applicationId;
  return {
    documents: ready ? live.documents : [],
    reviewNotes: ready ? live.reviewNotes : [],
    loading: !ready && !failed,
    failed: failed && !ready,
    reload,
  };
}
