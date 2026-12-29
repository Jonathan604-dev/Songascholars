"use client";

import * as React from "react";
import Image from "next/image";
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Eye,
  FileCheck2,
  FileDown,
  Printer,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { CertificateQr } from "@/components/shared/CertificateQr";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { brandConfig } from "@/lib/config/brand.config";
import {
  subscribeCacheInvalidation,
  subscribeConnected,
  subscribeLiveNotifications,
  subscribeStaffActivity,
} from "@/lib/realtime/socket-client";
import { useDepartment } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatDate } from "@/lib/utils/formatters";
import { downloadCertificatePdf } from "@/lib/utils/pdf-export";
import { runSoon } from "@/lib/utils/run-soon";
import { StaffPage } from "@/features/coordinators/staff-portal";

interface CertificateQueueItem {
  enrollmentId: string;
  participantId: string;
  learnerName: string;
  learnerEmail: string;
  cohortId: string;
  cohortName: string;
  programId: string;
  programName: string;
  enrollmentStatus: string;
  progressPercent: number;
  totalLessons: number;
  completedLessons: number;
  totalQuizzes: number;
  passedQuizzes: number;
  totalAssignments: number;
  submittedAssignments: number;
  allRequirementsMet: boolean;
  certificateId: string | null;
  certificateStatus: string | null;
  verificationCode: string | null;
  issuedAt: string | null;
  signatoryName: string | null;
  signatoryTitle: string | null;
  enrolledAt: string;
}

interface CertificateQueueResponse {
  stats: {
    totalLearners: number;
    pendingApproval: number;
    approvedIssued: number;
    inProgress: number;
  };
  items: CertificateQueueItem[];
}

type FilterTab = "all" | "pending" | "issued" | "in_progress";

function certificateStep(item: CertificateQueueItem): Exclude<FilterTab, "all"> {
  if (item.certificateStatus === "issued" || item.certificateStatus === "approved") return "issued";
  if (item.certificateStatus === "pending" || item.allRequirementsMet) return "pending";
  return "in_progress";
}

export default function CoordinatorCertificatesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [data, setData] = React.useState<CertificateQueueResponse | null>(null);
  const [activeTab, setActiveTab] = React.useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [approvingKey, setApprovingKey] = React.useState<string | null>(null);
  const [previewItem, setPreviewItem] = React.useState<CertificateQueueItem | null>(
    null
  );

  const userId = user?.id;
  const loadQueue = React.useCallback(
    async (forceFresh = false) => {
      if (!userId) {
        setLoading(false);
        return;
      }
      setError(null);
      try {
        const res =
          await liveCoordinatorApi.listCertificatesQueue<CertificateQueueResponse>(
            userId,
            forceFresh
          );
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load the certificates."
        );
      } finally {
        setLoading(false);
      }
    },
    [userId]
  );

  React.useEffect(() => runSoon(() => {
    void loadQueue(true);
  }), [loadQueue]);

  // Silent background Socket.IO real-time sync
  React.useEffect(() => {
    const unsubCache = subscribeCacheInvalidation((event) => {
      if (event.entity === "learning" || event.entity === "programs") {
        void loadQueue(true);
      }
    });
    const unsubNotif = subscribeLiveNotifications(() => {
      void loadQueue(true);
    });
    // A learner finished something, or got a certificate automatically
    const unsubActivity = subscribeStaffActivity(() => void loadQueue(true));
    const unsubConnected = subscribeConnected(() => void loadQueue(true));
    return () => {
      unsubCache();
      unsubNotif();
      unsubActivity();
      unsubConnected();
    };
  }, [loadQueue]);

  const handleApproveCertificate = async (item: CertificateQueueItem) => {
    const key = `${item.participantId}:${item.cohortId}`;
    setApprovingKey(key);
    try {
      const res = await liveCoordinatorApi.approveLearnerCertificate({
        participantId: item.participantId,
        cohortId: item.cohortId,
      });
      await invalidateEntityCache("learning");
      await loadQueue(true);
      toast.success(
        `Certificate given to ${item.learnerName} (${res.verificationCode}).`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not give the certificate."
      );
    } finally {
      setApprovingKey(null);
    }
  };

  const handleDownloadPdf = (item: CertificateQueueItem) => {
    if (!item.verificationCode) return;
    downloadCertificatePdf({
      studentName: item.learnerName,
      programName: item.programName,
      cohortName: item.cohortName,
      issuedDate: formatDate(item.issuedAt || item.enrolledAt),
      verificationCode: item.verificationCode,
      signatoryName: item.signatoryName,
      signatoryTitle: item.signatoryTitle,
    });
    toast.success("Certificate downloaded.");
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Certificate number ${code} copied.`);
    } catch {
      toast.info(`Certificate number: ${code}`);
    }
  };

  const { id: departmentId } = useDepartment();
  const items = React.useMemo(
    () => (data?.items ?? []).filter((i) => !departmentId || i.programId === departmentId),
    [data, departmentId]
  );

  const filteredItems = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => {
        return activeTab === "all" || certificateStep(item) === activeTab;
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.learnerName.toLowerCase().includes(q) ||
          item.learnerEmail.toLowerCase().includes(q) ||
          item.cohortName.toLowerCase().includes(q) ||
          (item.verificationCode ?? "").toLowerCase().includes(q)
        );
      });
  }, [items, activeTab, searchQuery]);

  const issuedCount = items.filter((i) => certificateStep(i) === "issued").length;
  const pendingCount = items.filter((i) => certificateStep(i) === "pending").length;
  const stats = {
    totalLearners: items.length,
    pendingApproval: pendingCount,
    approvedIssued: issuedCount,
    inProgress: items.length - issuedCount - pendingCount,
  };

  const kpis = [
    {
      label: "Students in total",
      value: stats.totalLearners,
      icon: Users,
      accent: "text-[#14265B] dark:text-slate-100",
    },
    {
      label: "Finished, no certificate yet",
      value: stats.pendingApproval,
      icon: Award,
      accent: "text-[#EF863E]",
    },
    {
      label: "Has a certificate",
      value: stats.approvedIssued,
      icon: CheckCircle2,
      accent: "text-emerald-700 dark:text-emerald-400",
    },
    {
      label: "Still learning",
      value: stats.inProgress,
      icon: Clock,
      accent: "text-slate-600 dark:text-slate-300",
    },
  ];

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "all", label: "All Students", count: stats.totalLearners },
    { id: "pending", label: "Finished, no certificate yet", count: stats.pendingApproval },
    { id: "issued", label: "Has a certificate", count: stats.approvedIssued },
    { id: "in_progress", label: "Still learning", count: stats.inProgress },
  ];

  return (
    <StaffPage title="Certificates">
        {loading && !data ? (
          <div className="space-y-6" aria-busy="true">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4 space-y-2">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-8 w-14" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <Card>
              <CardContent className="p-5 space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-xl" />
                ))}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="space-y-6">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
                Certificates
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Students get their certificate automatically when they finish a course. If someone finished but has none, a teacher may still have to mark their work, or their total mark is too low. You can also give it yourself here.
              </p>
            </div>

            {/* 4 Counting-Number KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {kpis.map((k) => {
                const Icon = k.icon;
                return (
                  <Card
                    key={k.label}
                    className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <CardContent className="flex items-start justify-between p-4">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                          {k.label}
                        </p>
                        <p className={cn("mt-1 font-serif text-3xl font-bold", k.accent)}>
                          {k.value}
                        </p>
                      </div>
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-[#EF863E]">
                        <Icon className="h-5 w-5" />
                      </span>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                        active
                          ? "bg-[#14265B] text-white"
                          : "bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-700 text-[#14265B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      )}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px]",
                          active
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        )}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student or course"
                  className="pl-9 h-9 text-xs bg-white dark:bg-slate-900"
                />
              </div>
            </div>

            {/* Queue List */}
            <Card className="dark:bg-slate-900 border-t-4 border-t-[#14265B]">
              <CardHeader className="pb-3">
                <CardTitle className="text-base text-[#14265B] dark:text-slate-100">
                  Students and their certificates ({filteredItems.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {filteredItems.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Nobody here.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredItems.map((item) => {
                      const isIssued =
                        item.certificateStatus === "issued" ||
                        item.certificateStatus === "approved";
                      const canApprove = !isIssued && item.allRequirementsMet;
                      const key = `${item.participantId}:${item.cohortId}`;
                      const isBusy = approvingKey === key;

                      return (
                        <div
                          key={item.enrollmentId}
                          className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                                {item.learnerName}
                              </p>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                ({item.learnerEmail})
                              </span>
                              {isIssued ? (
                                <Badge className="bg-emerald-700 text-white text-[10px]">
                                  Has a certificate
                                </Badge>
                              ) : canApprove ? (
                                <Badge className="bg-[#EF863E] text-white text-[10px]">
                                  Finished, no certificate yet
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[10px]">
                                  Still learning
                                </Badge>
                              )}
                            </div>

                            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {item.cohortName} ·{" "}
                              <span className="text-slate-500">
                                {item.programName}
                              </span>
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <BookOpen className="h-3.5 w-3.5 text-[#EF863E]" />
                                Lessons: {item.completedLessons}/{item.totalLessons}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <ClipboardCheck className="h-3.5 w-3.5 text-[#14265B] dark:text-slate-300" />
                                Quizzes passed: {item.passedQuizzes}/{item.totalQuizzes}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                                Assignments: {item.submittedAssignments}/
                                {item.totalAssignments}
                              </span>
                            </div>

                            <div className="max-w-xs space-y-1 pt-0.5">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-[#14265B] dark:text-slate-200">
                                <span>Course progress</span>
                                <span>{item.progressPercent}%</span>
                              </div>
                              <Progress value={item.progressPercent} />
                            </div>

                            {item.verificationCode && (
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  {item.verificationCode}
                                  {item.issuedAt &&
                                    ` · Issued ${formatDate(item.issuedAt)}`}
                                </span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    void handleCopyCode(item.verificationCode!)
                                  }
                                  className="h-6 px-1.5 text-[11px] gap-1"
                                >
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </Button>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isIssued && item.verificationCode ? (
                              <>
                                <SecondaryButton
                                  type="button"
                                  size="sm"
                                  onClick={() => setPreviewItem(item)}
                                  className="gap-1.5 text-xs"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  See it
                                </SecondaryButton>
                                <PrimaryButton
                                  type="button"
                                  size="sm"
                                  onClick={() => handleDownloadPdf(item)}
                                  className="gap-1.5 text-xs"
                                >
                                  <FileDown className="h-3.5 w-3.5" />
                                  Download PDF
                                </PrimaryButton>
                              </>
                            ) : (
                              <PrimaryButton
                                type="button"
                                size="sm"
                                disabled={!canApprove || isBusy}
                                onClick={() =>
                                  void handleApproveCertificate(item)
                                }
                                title={
                                  canApprove
                                    ? "Give this student the certificate now"
                                    : "The student must first finish all lessons, quizzes and assignments"
                                }
                                className="gap-1.5 text-xs"
                              >
                                <Award className="h-3.5 w-3.5" />
                                {isBusy
                                  ? "Giving..."
                                  : canApprove
                                  ? "Give certificate"
                                  : "Not finished yet"}
                              </PrimaryButton>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Official Certificate Preview & Print Modal */}
        <Dialog
          open={Boolean(previewItem)}
          onOpenChange={(open) => !open && setPreviewItem(null)}
        >
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle className="text-[#14265B] dark:text-slate-100">
                The certificate
              </DialogTitle>
              <DialogDescription>
                This is how the certificate looks.
              </DialogDescription>
            </DialogHeader>

            {previewItem && (
              <div className="rounded-xl border-4 border-[#14265B] bg-white p-6 sm:p-10 text-center space-y-5">
                <div className="border-2 border-[#EF863E] p-6 sm:p-8 space-y-4">
                  <div className="flex justify-center">
                    <Image
                      src={brandConfig.logos.officialPng}
                      alt="Songa Scholars Foundation"
                      width={72}
                      height={72}
                      className="h-16 w-16 object-contain"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#EF863E]">
                      Songa Scholars Foundation · Kigali, Rwanda
                    </p>
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B]">
                      Certificate of Completion
                    </h2>
                  </div>

                  <p className="text-xs uppercase tracking-widest text-slate-500">
                    This is proudly presented to
                  </p>

                  <p className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B] border-b-2 border-[#EF863E] inline-block pb-1 px-6">
                    {previewItem.learnerName}
                  </p>

                  <p className="text-sm text-slate-700 max-w-xl mx-auto">
                    for successfully fulfilling all learning and assessment
                    requirements for{" "}
                    <strong className="text-[#14265B]">
                      {previewItem.cohortName}
                    </strong>{" "}
                    under <strong>{previewItem.programName}</strong>.
                  </p>

                  <div className="pt-6 grid grid-cols-2 gap-6 max-w-lg mx-auto text-xs text-slate-600">
                    <div className="border-t border-slate-300 pt-2">
                      <p className="font-bold text-[#14265B]">
                        {formatDate(previewItem.issuedAt || previewItem.enrolledAt)}
                      </p>
                      <p className="text-[11px] text-slate-500">Date of Issue</p>
                    </div>
                    <div className="border-t border-slate-300 pt-2">
                      <p className="font-bold text-[#14265B]">
                        Songa Scholars Foundation
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Authorized Signature
                      </p>
                    </div>
                  </div>

                  {previewItem.verificationCode && (
                    <CertificateQr
                      code={previewItem.verificationCode}
                      className="mx-auto h-28 w-28"
                    />
                  )}
                  <p className="pt-2 text-[11px] font-mono text-slate-500">
                    Certificate number: {previewItem.verificationCode}
                  </p>
                </div>
              </div>
            )}

            <DialogFooter className="gap-2">
              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => window.print()}
                className="gap-1.5"
              >
                <Printer className="h-4 w-4" />
                Print
              </SecondaryButton>
              {previewItem && (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => handleDownloadPdf(previewItem)}
                  className="gap-1.5"
                >
                  <FileDown className="h-4 w-4" />
                  Download PDF
                </PrimaryButton>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </StaffPage>
  );
}
