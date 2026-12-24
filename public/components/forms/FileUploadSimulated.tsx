"use client";

import * as React from "react";
import { FileText, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import { IS_DEMO_MODE } from "@/lib/api/client";
import { uploadFileToNeonS3 } from "@/lib/api/media-upload";
import type { UploadedDocument } from "@/types";

const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface FileUploadSimulatedProps {
  ownerId: string;
  category: UploadedDocument["category"];
  documents: UploadedDocument[];
  onChange: (docs: UploadedDocument[]) => void;
  maxFiles?: number;
  label?: string;
}

export function FileUploadSimulated({
  ownerId,
  category,
  documents,
  onChange,
  maxFiles = 5,
  label = "Upload supporting file (PDF, JPG, PNG · max 5 MB)",
}: FileUploadSimulatedProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const [progress, setProgress] = React.useState<number | null>(null);

  const processFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (documents.length >= maxFiles) {
      toast.error(`Maximum of ${maxFiles} files allowed.`);
      return;
    }

    const file = files[0];
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error("Unsupported file type. Please choose PDF, JPG, or PNG.");
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      toast.error("File exceeds the 5 MB limit.");
      return;
    }

    if (!IS_DEMO_MODE) {
      setProgress(25);
      void uploadFileToNeonS3({
        file,
        purpose: "document",
        category,
      })
        .then((confirmed) => {
          const nextDoc: UploadedDocument = {
            id: confirmed.recordId,
            ownerId,
            name: file.name,
            sizeBytes: confirmed.sizeBytes,
            mimeType: file.type,
            category,
            uploadStatus: "uploaded",
            uploadedAt: new Date().toISOString(),
            simulated: true,
          };
          onChange([...documents, nextDoc]);
          setProgress(null);
          toast.success(`"${file.name}" uploaded.`);
        })
        .catch((err) => {
          setProgress(null);
          toast.error(
            err instanceof Error ? err.message : "Failed to upload document."
          );
        });
      return;
    }

    setProgress(25);
    setTimeout(() => setProgress(70), 150);
    setTimeout(() => {
      const nextDoc: UploadedDocument = {
        id: `doc_${Date.now()}`,
        ownerId,
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
        category,
        uploadStatus: "uploaded",
        uploadedAt: new Date().toISOString(),
        simulated: true,
      };
      onChange([...documents, nextDoc]);
      setProgress(null);
      toast.success(`"${file.name}" attached (simulated upload – metadata only).`);
    }, 350);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          processFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-[12px] border-2 border-dashed p-6 text-center transition-colors",
          dragging
            ? "border-[#EF863E] bg-[#FDEEE3]/50"
            : "border-[#CBD5E1] bg-[#F5F6FA]"
        )}
      >
        <UploadCloud className="mb-2 h-7 w-7 text-[#14265B]" aria-hidden="true" />
        <p className="text-sm font-bold text-[#14265B]">{label}</p>
        <p className="mt-1 text-xs text-[#64748B]">
          {IS_DEMO_MODE
            ? "Demo: only the file name, size and type are kept."
            : "Only you and the Songa team can open this file."}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={(e) => processFiles(e.target.files)}
          className="sr-only"
          aria-label={label}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => inputRef.current?.click()}
          className="mt-3"
        >
          Choose file
        </Button>
      </div>

      {progress !== null && (
        <div className="space-y-1">
          <span className="text-xs text-[#64748B]">Uploading...</span>
          <Progress value={progress} />
        </div>
      )}

      {documents.length > 0 && (
        <ul className="space-y-2">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-4 w-4 shrink-0 text-[#14265B]" />
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#14265B]">{doc.name}</p>
                  <p className="text-xs text-[#64748B]">
                    {formatBytes(doc.sizeBytes)} · {doc.category}
                    {IS_DEMO_MODE && " · Simulated"}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ${doc.name}`}
                onClick={() =>
                  onChange(documents.filter((d) => d.id !== doc.id))
                }
              >
                <Trash2 className="h-4 w-4 text-[#B91C1C]" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
