"use client";

import * as React from "react";
import { FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { EmptyState } from "@/components/shared/States";
import { FileUploadSimulated } from "@/components/forms/FileUploadSimulated";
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
import { liveDocumentsApi, type LiveDocumentRow } from "@/lib/api/live-services";
import { getPrivateDocumentDownloadUrl } from "@/lib/api/media-upload";
import { siteConfig } from "@/lib/config/site.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatBytes, formatDate } from "@/lib/utils/formatters";
import type { UploadedDocument } from "@/types";

const DOCUMENT_CATEGORIES = [
  "ID / Passport",
  "Academic Transcript",
  "Recommendation Letter",
  "CV",
  "Guardian Consent",
  "Other",
] as const;

export default function ApplicantDocumentsPage() {
  return siteConfig.demoMode ? <DemoDocumentsPage /> : <LiveDocumentsPage />;
}

function LiveDocumentsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const [category, setCategory] =
    React.useState<UploadedDocument["category"]>("ID / Passport");
  const [docs, setDocs] = React.useState<LiveDocumentRow[] | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<LiveDocumentRow | null>(null);

  const [refreshKey, setRefreshKey] = React.useState(0);
  const reload = React.useCallback(() => setRefreshKey((k) => k + 1), []);
  const userId = user?.id;

  React.useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    liveDocumentsApi
      .listMine(userId)
      .then((res) => {
        if (!cancelled) setDocs(res.documents ?? []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setDocs([]);
        toast.error(err instanceof Error ? err.message : "Could not load documents.");
      });
    return () => {
      cancelled = true;
    };
  }, [userId, refreshKey]);

  const handleDownload = async (doc: LiveDocumentRow) => {
    try {
      const { downloadUrl } = await getPrivateDocumentDownloadUrl(doc.id);
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open document.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await liveDocumentsApi.remove(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.file_name}".`);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete document.");
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="My Documents">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Upload New Document</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="max-w-xs space-y-1.5">
                <label
                  htmlFor="docs-category"
                  className="text-xs font-bold text-[#14265B]"
                >
                  Document category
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
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FileUploadSimulated
                ownerId={user?.id ?? ""}
                category={category}
                documents={[]}
                onChange={reload}
              />
            </CardContent>
          </Card>

          <section className="space-y-3">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Saved Documents ({docs?.length ?? 0})
            </h2>
            {docs === null ? (
              <p className="text-sm text-[#64748B]">Loading documents…</p>
            ) : docs.length === 0 ? (
              <EmptyState
                title="No documents uploaded yet"
                description="Documents uploaded here or inside your applications will appear in this list."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {docs.map((doc) => (
                  <Card key={doc.id}>
                    <CardContent className="flex items-center justify-between gap-3 pt-5">
                      <button
                        type="button"
                        onClick={() => void handleDownload(doc)}
                        className="flex min-w-0 items-start gap-3 text-left"
                      >
                        <FileText className="mt-1 h-5 w-5 shrink-0 text-[#14265B]" />
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-bold text-[#14265B] hover:underline">
                            {doc.file_name}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
                            <Badge variant="orange">{doc.category}</Badge>
                            <span>{formatBytes(Number(doc.size_bytes))}</span>
                            {doc.application_id && <span>· Attached to application</span>}
                            <span>· {formatDate(doc.created_at)}</span>
                          </div>
                        </div>
                      </button>
                      {/* Documents attached to an application are evidence for reviewers: keep them. */}
                      {!doc.application_id && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${doc.file_name}`}
                          onClick={() => setDeleteTarget(doc)}
                        >
                          <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>

        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          variant="destructive"
          title={`Delete "${deleteTarget?.file_name}"?`}
          description="This permanently deletes the file from secure storage."
          confirmLabel="Delete document"
          onConfirm={handleConfirmDelete}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}

function DemoDocumentsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { applications } = state.db;

  const [category, setCategory] =
    React.useState<UploadedDocument["category"]>("ID / Passport");
  const [standaloneDocs, setStandaloneDocs] = React.useState<UploadedDocument[]>(
    []
  );
  const [deleteTarget, setDeleteTarget] = React.useState<{
    appId?: string;
    doc: UploadedDocument;
  } | null>(null);

  const appDocs = React.useMemo(() => {
    return applications
      .filter((a) => a.applicantId === user?.id)
      .flatMap((a) =>
        a.documents.map((doc) => ({
          appId: a.id,
          reference: a.reference,
          doc,
        }))
      );
  }, [applications, user?.id]);

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.appId) {
      state.updateDb((db) => ({
        ...db,
        applications: db.applications.map((a) =>
          a.id === deleteTarget.appId
            ? {
                ...a,
                documents: a.documents.filter(
                  (d) => d.id !== deleteTarget.doc.id
                ),
              }
            : a
        ),
      }));
    } else {
      setStandaloneDocs((prev) =>
        prev.filter((d) => d.id !== deleteTarget.doc.id)
      );
    }
    toast.success(`Removed "${deleteTarget.doc.name}" (simulated).`);
  };

  const totalDocs = appDocs.length + standaloneDocs.length;

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="My Documents">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Attach New Document (Simulated)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="max-w-xs space-y-1.5">
                <label
                  htmlFor="docs-category"
                  className="text-xs font-bold text-[#14265B]"
                >
                  Document category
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
                    {[
                      "ID / Passport",
                      "Academic Transcript",
                      "Recommendation Letter",
                      "CV",
                      "Guardian Consent",
                      "Other",
                    ].map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FileUploadSimulated
                ownerId={user?.id ?? "usr_demo_applicant"}
                category={category}
                documents={standaloneDocs}
                onChange={setStandaloneDocs}
              />
            </CardContent>
          </Card>

          <section className="space-y-3">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Saved Documents ({totalDocs})
            </h2>
            {totalDocs === 0 ? (
              <EmptyState
                title="No documents attached yet"
                description="Documents uploaded here or inside your applications will appear in this list."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {appDocs.map(({ appId, reference, doc }) => (
                  <Card key={doc.id}>
                    <CardContent className="flex items-center justify-between gap-3 pt-5">
                      <div className="flex items-start gap-3 min-w-0">
                        <FileText className="mt-1 h-5 w-5 shrink-0 text-[#14265B]" />
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-bold text-[#14265B]">
                            {doc.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
                            <Badge variant="orange">{doc.category}</Badge>
                            <span>{formatBytes(doc.sizeBytes)}</span>
                            <span>· {reference}</span>
                            <span>· {formatDate(doc.uploadedAt)}</span>
                          </div>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${doc.name}`}
                        onClick={() => setDeleteTarget({ appId, doc })}
                      >
                        <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                      </Button>
                    </CardContent>
                  </Card>
                ))}

                {standaloneDocs.map((doc) => (
                  <Card key={doc.id}>
                    <CardContent className="flex items-center justify-between gap-3 pt-5">
                      <div className="flex items-start gap-3 min-w-0">
                        <FileText className="mt-1 h-5 w-5 shrink-0 text-[#14265B]" />
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-bold text-[#14265B]">
                            {doc.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
                            <Badge variant="orange">{doc.category}</Badge>
                            <span>{formatBytes(doc.sizeBytes)}</span>
                            <span>· Simulated</span>
                          </div>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${doc.name}`}
                        onClick={() => setDeleteTarget({ doc })}
                      >
                        <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>

        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          variant="destructive"
          title={`Remove "${deleteTarget?.doc.name}"?`}
          description="This removes the simulated file metadata from your account."
          confirmLabel="Remove document"
          onConfirm={handleConfirmDelete}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
