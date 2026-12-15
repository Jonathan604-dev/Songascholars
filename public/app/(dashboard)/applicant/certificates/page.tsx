"use client";

import * as React from "react";
import Image from "next/image";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Copy,
  Eye,
  FileDown,
  GraduationCap,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStudentWorkspace,
  type StudentCertificateItem,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { brandConfig } from "@/lib/config/brand.config";
import { formatDate } from "@/lib/utils/formatters";
import { downloadCertificatePdf } from "@/lib/utils/pdf-export";

export default function ApplicantCertificatesPage() {
  const { user, data, loading, reload } = useStudentWorkspace();
  const certificates = data?.certificates ?? [];
  const enrolledCourses = data?.enrolledCourses ?? [];

  const [previewCert, setPreviewCert] = React.useState<StudentCertificateItem | null>(
    null
  );
  const [evaluatingCohortId, setEvaluatingCohortId] = React.useState<string | null>(
    null
  );
  const [lastCheckResult, setLastCheckResult] = React.useState<{
    cohortName: string;
    eligible: boolean;
    checks: Array<{ key: string; label: string; passed: boolean; detail: string }>;
  } | null>(null);

  // Public verification lookup
  const [verifyCodeInput, setVerifyCodeInput] = React.useState("");
  const [verifying, setVerifying] = React.useState(false);
  const [verifyResult, setVerifyResult] = React.useState<{
    valid: boolean;
    verificationCode: string;
    learnerName?: string;
    courseTitle?: string;
    programName?: string;
    issuedAt?: string;
    message?: string;
  } | null>(null);

  const studentFullName = user
    ? `${user.firstName} ${user.lastName}`.trim()
    : "Songa Scholar";

  const issuedCount = certificates.filter(
    (c) => c.status === "issued" || c.status === "approved"
  ).length;
  const completedCoursesCount = enrolledCourses.filter(
    (c) => c.enrollmentStatus === "completed" || c.progressPercent >= 100
  ).length;

  const handleEvaluateCourse = async (cohortId: string, cohortName: string) => {
    setEvaluatingCohortId(cohortId);
    try {
      const res = await liveLearningApi.evaluateCourseCompletion(cohortId);
      setLastCheckResult({
        cohortName,
        eligible: res.eligible,
        checks: res.checks,
      });
      if (res.eligible && res.certificate) {
        await reload(true);
        toast.success(
          `Congratulations! Certificate ${res.certificate.verificationCode} has been issued.`
        );
      } else {
        toast.info(
          "Completion rules checked. Complete remaining requirements to unlock your certificate."
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not evaluate completion rules."
      );
    } finally {
      setEvaluatingCohortId(null);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = verifyCodeInput.trim();
    if (!code) return;
    setVerifying(true);
    try {
      const res = await liveLearningApi.verifyCertificate(code);
      setVerifyResult(res);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not verify certificate."
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleDownloadPdf = (cert: StudentCertificateItem) => {
    downloadCertificatePdf({
      studentName: studentFullName,
      programName: cert.programName,
      cohortName: cert.cohortName,
      issuedDate: formatDate(cert.issuedAt || cert.createdAt),
      verificationCode: cert.verificationCode,
    });
    toast.success("Official Certificate PDF downloaded.");
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Verification code ${code} copied.`);
    } catch {
      toast.info(`Verification code: ${code}`);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Certificates">
        {loading && !data ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-xl" />
              ))}
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <Skeleton className="h-48 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 3 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="border-t-4 border-t-[#14265B] dark:bg-slate-900">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Certificates Earned
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B] dark:text-slate-100">
                      {issuedCount}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] dark:bg-slate-800 text-[#14265B] dark:text-slate-100">
                    <Award className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857] dark:bg-slate-900">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Courses Completed
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857] dark:text-emerald-400">
                      {completedCoursesCount}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#047857] dark:text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E] dark:bg-slate-900">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Enrolled Courses
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#EF863E]">
                      {enrolledCourses.length}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-orange-50 dark:bg-orange-950/40 text-[#EF863E]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Issued Certificates Grid */}
            {certificates.length === 0 ? (
              <Card className="dark:bg-slate-900">
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF2FF] dark:bg-slate-800 text-[#14265B] dark:text-slate-100">
                    <Award className="h-6 w-6" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    No certificates issued yet
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#64748B] dark:text-slate-400">
                    Complete all required lessons, quizzes, and assignments in
                    your enrolled course to automatically unlock your official
                    Songa Scholars Foundation certificate.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                {certificates.map((cert) => {
                  const canDownload =
                    cert.status === "issued" || cert.status === "approved";
                  return (
                    <Card
                      key={cert.id}
                      className="flex flex-col justify-between border-t-4 border-t-[#EF863E] dark:bg-slate-900"
                    >
                      <CardHeader className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="orange">{cert.programName}</Badge>
                          <StatusBadge status={cert.status} />
                        </div>
                        <CardTitle className="font-serif text-xl text-[#14265B] dark:text-slate-100">
                          {cert.cohortName}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs text-[#64748B] dark:text-slate-400">
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#14265B] dark:text-slate-100">
                            <ShieldCheck className="h-4 w-4 text-[#047857]" />
                            {cert.verificationCode}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleCopyCode(cert.verificationCode)}
                            className="h-7 px-2 text-[11px] gap-1"
                          >
                            <Copy className="h-3 w-3" />
                            Copy
                          </Button>
                        </div>
                        <p>
                          Issued:{" "}
                          {cert.issuedAt
                            ? formatDate(cert.issuedAt)
                            : "Pending final issuance"}
                        </p>
                      </CardContent>
                      <CardFooter className="border-t border-[#E5E7EB] dark:border-slate-800 pt-3 flex flex-wrap justify-end gap-2">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          disabled={!canDownload}
                          onClick={() => setPreviewCert(cert)}
                          className="gap-1.5"
                        >
                          <Eye className="h-4 w-4" />
                          <span>Preview &amp; Print</span>
                        </SecondaryButton>
                        <PrimaryButton
                          type="button"
                          size="sm"
                          disabled={!canDownload}
                          onClick={() => handleDownloadPdf(cert)}
                          className="gap-1.5"
                        >
                          <FileDown className="h-4 w-4" />
                          <span>Download PDF</span>
                        </PrimaryButton>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Check Course Completion Eligibility */}
            {enrolledCourses.length > 0 && (
              <Card className="dark:bg-slate-900">
                <CardHeader>
                  <CardTitle className="text-base text-[#14265B] dark:text-slate-100 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#EF863E]" />
                    Course Completion &amp; Certificate Eligibility
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {enrolledCourses.map((course) => {
                      const alreadyIssued = certificates.some(
                        (c) => c.cohortId === course.cohortId
                      );
                      return (
                        <div
                          key={course.enrollmentId}
                          className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#14265B] dark:text-slate-100">
                              {course.cohortName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {course.completedLessons}/{course.totalLessons} lessons ·{" "}
                              {course.progressPercent}% progress
                            </p>
                          </div>
                          {alreadyIssued ? (
                            <Badge className="bg-emerald-700 text-white">
                              Certificate Issued
                            </Badge>
                          ) : (
                            <SecondaryButton
                              type="button"
                              size="sm"
                              disabled={evaluatingCohortId === course.cohortId}
                              onClick={() =>
                                void handleEvaluateCourse(
                                  course.cohortId,
                                  course.cohortName
                                )
                              }
                            >
                              {evaluatingCohortId === course.cohortId
                                ? "Checking..."
                                : "Check Eligibility & Claim"}
                            </SecondaryButton>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {lastCheckResult && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2">
                      <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                        Completion Rules — {lastCheckResult.cohortName}
                      </p>
                      <div className="space-y-1.5">
                        {lastCheckResult.checks.map((c) => (
                          <div
                            key={c.key}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                              {c.passed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                              )}
                              {c.label}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {c.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Public Certificate Verification Checker */}
            <Card className="dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-base text-[#14265B] dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#047857]" />
                  Verify Official Songa Certificate
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <form
                  onSubmit={handleVerifyCode}
                  className="flex flex-wrap items-center gap-2"
                >
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={verifyCodeInput}
                      onChange={(e) => setVerifyCodeInput(e.target.value)}
                      placeholder="Enter verification code (e.g. SONGA-2026-XXXXXXXX)"
                      className="pl-9 text-xs"
                    />
                  </div>
                  <PrimaryButton type="submit" size="sm" disabled={verifying}>
                    {verifying ? "Verifying..." : "Verify Code"}
                  </PrimaryButton>
                </form>

                {verifyResult && (
                  <div
                    className={
                      verifyResult.valid
                        ? "rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 text-xs space-y-1"
                        : "rounded-xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/30 p-3.5 text-xs"
                    }
                  >
                    {verifyResult.valid ? (
                      <>
                        <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" />
                          Verified Authentic Certificate — {verifyResult.verificationCode}
                        </p>
                        <p className="text-slate-700 dark:text-slate-200">
                          Recipient: <strong>{verifyResult.learnerName}</strong> · Course:{" "}
                          <strong>{verifyResult.courseTitle}</strong> ({verifyResult.programName})
                        </p>
                        {verifyResult.issuedAt && (
                          <p className="text-[11px] text-slate-500">
                            Issued on {formatDate(verifyResult.issuedAt)} by Songa Scholars Foundation
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="font-semibold text-red-700 dark:text-red-400">
                        {verifyResult.message || "Certificate code not found."}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Official Songa Certificate Preview & Print Modal */}
        <Dialog
          open={Boolean(previewCert)}
          onOpenChange={(open) => !open && setPreviewCert(null)}
        >
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle className="text-[#14265B] dark:text-slate-100">
                Official Certificate Preview
              </DialogTitle>
              <DialogDescription>
                Download as PDF or print directly for your portfolio.
              </DialogDescription>
            </DialogHeader>

            {previewCert && (
              <div className="rounded-xl border-4 border-[#14265B] bg-white p-6 sm:p-10 text-center space-y-5 shadow-sm">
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
                    {studentFullName}
                  </p>

                  <p className="text-sm text-slate-700 max-w-xl mx-auto">
                    for successfully fulfilling all learning and assessment
                    requirements for{" "}
                    <strong className="text-[#14265B]">
                      {previewCert.cohortName}
                    </strong>{" "}
                    under <strong>{previewCert.programName}</strong>.
                  </p>

                  <div className="pt-6 grid grid-cols-2 gap-6 max-w-lg mx-auto text-xs text-slate-600">
                    <div className="border-t border-slate-300 pt-2">
                      <p className="font-bold text-[#14265B]">
                        {formatDate(previewCert.issuedAt || previewCert.createdAt)}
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

                  <p className="pt-2 text-[11px] font-mono text-slate-500">
                    Verification ID: {previewCert.verificationCode}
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
                Print Certificate
              </SecondaryButton>
              {previewCert && (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => handleDownloadPdf(previewCert)}
                  className="gap-1.5"
                >
                  <FileDown className="h-4 w-4" />
                  Download PDF
                </PrimaryButton>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
