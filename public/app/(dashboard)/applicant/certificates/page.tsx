"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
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
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { CertificateQr } from "@/components/shared/CertificateQr";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { CountCard } from "@/components/shared/CountCard";
import { EmptyState, ErrorState } from "@/components/shared/States";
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
import { classroomHref, isCourseFinished } from "@/features/student/learner-data";
import {
  isReady,
  useCertificateChecks,
  type CourseCheck,
} from "@/features/student/useCertificateChecks";
import {
  useStudentWorkspace,
  type StudentCertificateItem,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { brandConfig } from "@/lib/config/brand.config";
import { formatDate, formatPersonName } from "@/lib/utils/formatters";
import { downloadCertificatePdf } from "@/lib/utils/pdf-export";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** The server's checks in the words of the learner. */
const CHECK_WORDS: Record<string, (r: CourseCheck) => string> = {
  lessons: () => "Finish all lessons",
  quizzes: () => "Pass the quizzes",
  assignments: () => "Send the assignments",
  score: (r) => `Get ${r.rules.minOverallScore}% or more in total`,
};

export default function ApplicantCertificatesPage() {
  const { t } = useLanguage();
  const { user, data, loading, error, reload } = useStudentWorkspace();
  const certificates = data?.certificates ?? [];
  const enrolledCourses = data?.enrolledCourses ?? [];

  const [previewCert, setPreviewCert] = React.useState<StudentCertificateItem | null>(
    null
  );
  const { results, checkingId, check } = useCertificateChecks(data, reload);
  const [shownId, setShownId] = React.useState<string | null>(null);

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

  const studentFullName = formatPersonName(user?.firstName, user?.lastName);

  const ready = certificates.filter(isReady);
  const readyIds = new Set(ready.map((c) => c.cohortId));
  const coursesLeft = enrolledCourses.filter(
    (c) => c.certificateEnabled !== false && !readyIds.has(c.cohortId)
  );

  const showWhatIsLeft = async (cohortId: string) => {
    if (await check(cohortId)) setShownId(cohortId);
    else toast.error(t("Could not check your course. Please try again."));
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
        err instanceof Error ? err.message : t("Could not check this code. Please try again.")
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
      signatoryName: cert.signatoryName,
      signatoryTitle: cert.signatoryTitle,
    });
    toast.success(t("Certificate downloaded."));
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(t("Code copied."));
    } catch {
      toast.info(t("Code: {0}", code));
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Certificates")}>
        {loading && !data ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-xl" />
              ))}
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <Skeleton className="h-48 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          </div>
        ) : !data ? (
          <ErrorState
            title={t("Could not load your certificates")}
            message={t(error ?? "Please try again.")}
            onRetry={() => void reload(true)}
          />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              <CountCard label={t("My certificates")} value={ready.length} icon={Award} />
              <CountCard
                label={t("Courses finished")}
                value={enrolledCourses.filter(isCourseFinished).length}
                tone="green"
                icon={CheckCircle2}
              />
              <CountCard
                label={t("My courses")}
                value={enrolledCourses.length}
                tone="orange"
                icon={GraduationCap}
              />
            </div>

            {ready.length === 0 ? (
              <EmptyState
                icon={<Award className="h-5 w-5" />}
                title={t("No certificates yet")}
                description={t("Finish all the lessons, quizzes and assignments of a course. Your certificate then comes here by itself.")}
                action={
                  <PrimaryButton size="sm" asChild>
                    <Link href={enrolledCourses.length ? "/applicant/my-courses" : "/applicant/courses"}>
                      {enrolledCourses.length ? t("Go to my courses") : t("Browse Courses")}
                    </Link>
                  </PrimaryButton>
                }
              />
            ) : (
              <ul className="grid gap-6 md:grid-cols-2">
                {ready.map((cert) => (
                  <li key={cert.id}>
                    <Card className="flex h-full flex-col justify-between border-t-4 border-t-[#EF863E]">
                      <CardHeader className="space-y-2">
                        <Badge variant="orange" className="w-fit">
                          {cert.programName}
                        </Badge>
                        <CardTitle className="font-serif text-xl text-[#14265B]">
                          {cert.cohortName}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs text-[#64748B]">
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-3 py-2">
                          <span className="inline-flex min-w-0 items-center gap-1.5 break-all font-semibold text-[#14265B]">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-[#047857]" />
                            {cert.verificationCode}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleCopyCode(cert.verificationCode)}
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <Copy className="h-3 w-3" />
                            {t("Copy")}
                          </Button>
                        </div>
                        <p>{t("Given on")}{" "}{formatDate(cert.issuedAt || cert.createdAt)}</p>
                      </CardContent>
                      <CardFooter className="flex flex-wrap justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                        <SecondaryButton type="button" size="sm" onClick={() => setPreviewCert(cert)}>
                          <Eye className="h-4 w-4" />
                          <span>{t("See and print")}</span>
                        </SecondaryButton>
                        <PrimaryButton type="button" size="sm" onClick={() => handleDownloadPdf(cert)}>
                          <FileDown className="h-4 w-4" />
                          <span>{t("Download PDF")}</span>
                        </PrimaryButton>
                      </CardFooter>
                    </Card>
                  </li>
                ))}
              </ul>
            )}

            {coursesLeft.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg text-[#14265B]">{t("Next certificates")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {coursesLeft.map((course) => {
                      const result = results[course.cohortId];
                      const open = shownId === course.cohortId && result && !result.waitingForTeacher;
                      return (
                        <li key={course.enrollmentId} className="space-y-3 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[#14265B]">{course.cohortName}</p>
                              <p className="text-xs text-[#64748B]">
                                {result?.waitingForTeacher
                                  ? t("You did everything. Your teacher is checking your work. Your certificate comes here after that.")
                                  : course.totalLessons === 0
                                    ? t("The lessons are not here yet")
                                    : t("{0} of {1} lessons finished", course.completedLessons, course.totalLessons)}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {!result?.waitingForTeacher && (
                                <SecondaryButton
                                  type="button"
                                  size="sm"
                                  aria-expanded={Boolean(open)}
                                  loading={checkingId === course.cohortId}
                                  onClick={() =>
                                    open ? setShownId(null) : void showWhatIsLeft(course.cohortId)
                                  }
                                >
                                  {open ? t("Close") : t("What is left?")}
                                </SecondaryButton>
                              )}
                              <PrimaryButton size="sm" asChild>
                                <Link href={classroomHref(course)}>{t("Go to course")}</Link>
                              </PrimaryButton>
                            </div>
                          </div>
                          {open && (
                            <ul className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-sm">
                              {result.checks.map((c) => (
                                <li key={c.key} className="flex items-start justify-between gap-3">
                                  <span className="flex items-start gap-1.5 text-[#1E293B]">
                                    {c.passed ? (
                                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                                    ) : (
                                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C26227]" />
                                    )}
                                    {t(CHECK_WORDS[c.key]?.(result) ?? c.label)}
                                  </span>
                                  <span className="shrink-0 text-xs text-[#64748B]">{c.detail}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
            )}

            {/* Public Certificate Verification Checker */}
            <Card className="dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-base text-[#14265B] dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#047857]" />
                  {t("Check a Certificate Code")}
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
                      aria-label={t("Certificate code")}
                      placeholder={t("Write the code of the certificate")}
                      className="pl-9 text-xs"
                    />
                  </div>
                  <PrimaryButton type="submit" size="sm" disabled={verifying}>
                    {verifying ? t("Checking...") : t("Check")}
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
                          {t("This certificate is real:")}{" "}{verifyResult.verificationCode}
                        </p>
                        <p className="text-slate-700 dark:text-slate-200">
                          {t("Name:")}{" "}<strong>{verifyResult.learnerName}</strong>{" "}{t("· Course:")}{" "}
                          <strong>{verifyResult.courseTitle}</strong> ({verifyResult.programName})
                        </p>
                        {verifyResult.issuedAt && (
                          <p className="text-[11px] text-slate-500">
                            {t("Issued on")}{" "}{formatDate(verifyResult.issuedAt)}{" "}{t("by Songa Scholars Foundation")}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="font-semibold text-red-700 dark:text-red-400">
                        {t(verifyResult.message) || t("We did not find this code.")}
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
                {t("Your Certificate")}
              </DialogTitle>
              <DialogDescription>
                {t("Download it as a PDF or print it.")}
              </DialogDescription>
            </DialogHeader>

            {previewCert && (
              <div className="certificate-paper rounded-xl border-4 border-[#14265B] bg-white p-6 sm:p-10 text-center space-y-5 shadow-sm">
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
                      {t("Songa Scholars Foundation · Kigali, Rwanda")}
                    </p>
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B]">
                      {t("Certificate of Completion")}
                    </h2>
                  </div>

                  <p className="text-xs uppercase tracking-widest text-slate-500">
                    {t("This certificate is given to")}
                  </p>

                  <p className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B] border-b-2 border-[#EF863E] inline-block pb-1 px-6">
                    {studentFullName}
                  </p>

                  <p className="text-sm text-slate-700 max-w-xl mx-auto">
                    {t("for finishing every part of the course")}{" "}
                    <strong className="text-[#14265B]">
                      {previewCert.cohortName}
                    </strong>{" "}
                    {t("in")}{" "}<strong>{previewCert.programName}</strong>.
                  </p>

                  <div className="pt-6 grid grid-cols-2 gap-6 max-w-lg mx-auto text-xs text-slate-600">
                    <div className="border-t border-slate-300 pt-2">
                      <p className="font-bold text-[#14265B]">
                        {formatDate(previewCert.issuedAt || previewCert.createdAt)}
                      </p>
                      <p className="text-[11px] text-slate-500">{t("Date")}</p>
                    </div>
                    <div className="border-t border-slate-300 pt-2">
                      <p className="font-bold text-[#14265B]">
                        {previewCert.signatoryName || t("Songa Scholars Foundation")}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {(previewCert.signatoryName && previewCert.signatoryTitle) || t("Signature")}
                      </p>
                    </div>
                  </div>

                  <CertificateQr code={previewCert.verificationCode} className="mx-auto h-28 w-28" />
                  <p className="pt-2 text-[11px] font-mono text-slate-500">
                    {t("Certificate code:")}{" "}{previewCert.verificationCode}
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
                {t("Print")}
              </SecondaryButton>
              {previewCert && (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => handleDownloadPdf(previewCert)}
                  className="gap-1.5"
                >
                  <FileDown className="h-4 w-4" />
                  {t("Download PDF")}
                </PrimaryButton>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
