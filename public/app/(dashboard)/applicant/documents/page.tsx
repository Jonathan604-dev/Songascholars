"use client";

import * as React from "react";
import { Download, FileText, FolderOpen, HardDrive, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { CountCard } from "@/components/shared/CountCard";
import { SearchInput } from "@/components/shared/SearchInput";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { FileUpload } from "@/components/forms/FileUpload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { liveDocumentsApi, type LiveDocumentRow } from "@/lib/api/live-services";
import { getPrivateDocumentDownloadUrl } from "@/lib/api/media-upload";
import { useLive } from "@/lib/realtime/useLive";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatBytes, formatDate } from "@/lib/utils/formatters";
import type { UploadedDocument } from "@/types";
import { useLanguage } from "@/lib/i18n/useLanguage";

const DOCUMENT_CATEGORIES = [
  "ID / Passport",
  "Academic Transcript",
  "Recommendation Letter",
  "CV",
  "Guardian Consent",
  "Other",
] as const;

export default function ApplicantDocumentsPage() {
  const { t } = useLanguage();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const [category, setCategory] =
    React.useState<UploadedDocument["category"]>("ID / Passport");
  const [deleteTarget, setDeleteTarget] = React.useState<LiveDocumentRow | null>(null);
  const [search, setSearch] = React.useState("");
  const [kind, setKind] = React.useState("all");

  const { data, error, reload } = useLive(
    user?.id,
    async (fresh) => (await liveDocumentsApi.listMine(user?.id ?? "", fresh)).documents ?? [],
    ["documents", "applications", "learning"]
  );
  const docs = data ?? [];
  const kinds = [...new Set(docs.map((d) => d.category))].sort();
  const q = search.trim().toLowerCase();
  const shown = docs.filter(
    (d) =>
      (kind === "all" || d.category === kind) &&
      (!q || `${d.file_name} ${d.used_in ?? ""}`.toLowerCase().includes(q))
  );
  const totalBytes = docs.reduce((sum, d) => sum + Number(d.size_bytes), 0);

  const handleDownload = async (doc: LiveDocumentRow) => {
    try {
      const { downloadUrl } = await getPrivateDocumentDownloadUrl(doc.id);
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not open document."));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await liveDocumentsApi.remove(deleteTarget.id);
      toast.success(t("Deleted \"{0}\".", deleteTarget.file_name));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not delete document."));
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("My Documents")}>
        <div className="space-y-6">
          {data && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              <CountCard label={t("My files")} value={docs.length} icon={FolderOpen} />
              <CountCard
                label={t("Used in applications and assignments")}
                value={docs.filter((d) => d.used_in).length}
                tone="green"
                icon={Paperclip}
              />
              <CountCard
                label={t("Size of all files")}
                value={formatBytes(totalBytes)}
                tone="blue"
                icon={HardDrive}
              />
            </div>
          )}
          <Card>
            <CardHeader>
              <CardTitle>{t("Add a File")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="max-w-xs space-y-1.5">
                <label
                  htmlFor="docs-category"
                  className="text-xs font-bold text-[#14265B]"
                >
                  {t("What is it?")}
                </label>
                <Select
                  value={category}
                  onValueChange={(v) =>
                    setCategory(v as UploadedDocument["category"])
                  }
                >
                  <SelectTrigger id="docs-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {t(cat)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FileUpload
                ownerId={user?.id ?? ""}
                category={category}
                documents={[]}
                onChange={() => void reload(true)}
              />
            </CardContent>
          </Card>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-bold text-[#14265B]">{t("My Files")}</h2>
              {docs.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <SearchInput value={search} onChange={setSearch} placeholder={t("Search files...")} />
                  <Select value={kinds.includes(kind) ? kind : "all"} onValueChange={setKind}>
                    <SelectTrigger className="w-[190px] bg-white" aria-label={t("Which kind of file")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("All kinds")}</SelectItem>
                      {kinds.map((k) => (
                        <SelectItem key={k} value={k}>
                          {k}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            {data === null && error ? (
              <ErrorState
                title={t("Could not load your files")}
                message={t(error)}
                onRetry={() => void reload(true)}
              />
            ) : data === null ? (
              <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-[12px]" />
                ))}
              </div>
            ) : shown.length === 0 ? (
              <EmptyState
                title={docs.length === 0 ? t("No files yet") : t("Nothing matches your search")}
                description={
                  docs.length === 0
                    ? t("Files you add here, in an application or in an assignment will show in this list.")
                    : t("Try another word or another kind of file.")
                }
              />
            ) : (
              <ul className="grid gap-4 md:grid-cols-2">
                {shown.map((doc) => (
                  <li key={doc.id}>
                    <Card className="h-full">
                      <CardContent className="space-y-3 pt-5">
                        <div className="flex items-start gap-3">
                          <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#14265B]" />
                          <div className="min-w-0 space-y-1.5">
                            <p className="break-words text-sm font-bold text-[#14265B]">
                              {doc.file_name}
                            </p>
                            <p className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
                              <Badge variant="orange">{t(doc.category)}</Badge>
                              <span>{formatBytes(Number(doc.size_bytes))}</span>
                              <span>· {formatDate(doc.created_at)}</span>
                            </p>
                            {doc.used_in && (
                              <p className="text-xs text-[#64748B]">{t("Used in:")}{" "}{doc.used_in}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={t("Open {0}", doc.file_name)}
                            onClick={() => void handleDownload(doc)}
                          >
                            <Download className="h-4 w-4" />
                            <span>{t("Open")}</span>
                          </Button>
                          {/* Files of sent work stay: the team still reads them. */}
                          {doc.in_use ? (
                            <span className="text-xs text-[#64748B]">
                              {t("You sent this file, so it stays here.")}
                            </span>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={t("Delete {0}", doc.file_name)}
                              onClick={() => setDeleteTarget(doc)}
                            >
                              <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                              <span>{t("Delete")}</span>
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          variant="destructive"
          title={t("Delete \"{0}\"?", deleteTarget?.file_name)}
          description={t("The file will be gone for good.")}
          confirmLabel={t("Delete")}
          onConfirm={handleConfirmDelete}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

