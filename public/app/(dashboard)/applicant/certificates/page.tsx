"use client";

import * as React from "react";
import { Award, CheckCircle2, FileDown, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";
import { downloadCertificatePdf } from "@/lib/utils/pdf-export";

export default function ApplicantCertificatesPage() {
  const { user, data, loading } = useStudentWorkspace();
  const certificates = data?.certificates ?? [];

  const issuedCount = certificates.filter(
    (c) => c.status === "issued" || c.status === "approved"
  ).length;

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Certificates">
        {loading && !data ? (
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-48 w-full rounded-[12px]" />
            <Skeleton className="h-48 w-full rounded-[12px]" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* 2 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Certificates
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {certificates.length}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <Award className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Ready to Download
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {issuedCount}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {certificates.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF2FF] text-[#14265B]">
                    <Award className="h-6 w-6" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#14265B]">
                    No certificates issued yet
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#64748B]">
                    Complete your course lessons, sessions, and assignments. Once
                    approved by your program coordinator, your official Songa
                    certificate PDF will appear here.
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
                      className="flex flex-col justify-between border-t-4 border-t-[#EF863E]"
                    >
                      <CardHeader className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="orange">{cert.programName}</Badge>
                          <StatusBadge status={cert.status} />
                        </div>
                        <CardTitle className="font-serif text-xl text-[#14265B]">
                          {cert.cohortName}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs text-[#64748B]">
                        <p className="inline-flex items-center gap-1.5 font-semibold text-[#14265B]">
                          <ShieldCheck className="h-4 w-4 text-[#047857]" />
                          Verification Code: {cert.verificationCode}
                        </p>
                        <p>
                          Issued:{" "}
                          {cert.issuedAt
                            ? formatDate(cert.issuedAt)
                            : "Pending final issuance"}
                        </p>
                      </CardContent>
                      <CardFooter className="border-t border-[#E5E7EB] pt-3 flex justify-end">
                        <PrimaryButton
                          type="button"
                          size="sm"
                          disabled={!canDownload}
                          onClick={() => {
                            downloadCertificatePdf({
                              studentName: user
                                ? `${user.firstName} ${user.lastName}`.trim()
                                : "Songa Scholar",
                              programName: cert.programName,
                              cohortName: cert.cohortName,
                              issuedDate: formatDate(
                                cert.issuedAt || cert.createdAt
                              ),
                              verificationCode: cert.verificationCode,
                            });
                            toast.success("Certificate PDF downloaded.");
                          }}
                        >
                          <FileDown className="h-4 w-4" />
                          <span>Download PDF Certificate</span>
                        </PrimaryButton>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
