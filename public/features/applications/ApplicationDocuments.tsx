"use client";

import * as React from "react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Skeleton } from "@/components/ui/skeleton";
import { getPrivateDocumentDownloadUrl } from "@/lib/api/media-upload";
import { formatBytes } from "@/lib/utils/formatters";
import type { UploadedDocument } from "@/types";

/** The files an applicant sent, for the staff who read the application. */
export function ApplicationDocuments({
  documents,
  status,
}: {
  documents: UploadedDocument[];
  status: "loading" | "ready" | "error";
}) {
  const open = async (id: string) => {
    try {
      const { downloadUrl } = await getPrivateDocumentDownloadUrl(id);
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open the document.");
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-[#14265B] dark:text-white">
        Documents{status === "ready" ? ` (${documents.length})` : ""}
      </p>
      {status === "loading" && <Skeleton className="h-10 w-full" />}
      {status === "error" && (
        <p className="text-xs text-[#64748B]">
          Could not load the documents. Please open this page again.
        </p>
      )}
      {status === "ready" && documents.length === 0 && (
        <p className="text-xs text-[#64748B]">No documents were sent.</p>
      )}
      {documents.map((doc) => (
        <div
          key={doc.id}
          className="flex items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs dark:border-slate-700"
        >
          <span className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-[#C26227]" />
            <span className="truncate">
              {doc.name} ({doc.category}, {formatBytes(doc.sizeBytes)})
            </span>
          </span>
          <SecondaryButton type="button" size="sm" onClick={() => void open(doc.id)}>
            Open
          </SecondaryButton>
        </div>
      ))}
    </div>
  );
}
