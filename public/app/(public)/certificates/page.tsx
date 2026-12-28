"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { liveLearningApi } from "@/lib/api/live-services";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";

type CheckResult = Awaited<ReturnType<typeof liveLearningApi.verifyCertificate>>;

function CertificateCheck() {
  const linkedCode = useSearchParams().get("code") ?? "";
  const [code, setCode] = React.useState(linkedCode);
  const [checking, setChecking] = React.useState(false);
  const [result, setResult] = React.useState<CheckResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const check = React.useCallback(async (value: string) => {
    if (!value.trim()) return;
    setChecking(true);
    setError(null);
    setResult(null);
    try {
      setResult(await liveLearningApi.verifyCertificate(value.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check this code. Please try again.");
    } finally {
      setChecking(false);
    }
  }, []);

  // A scanned QR code opens this page with the code in the address.
  React.useEffect(() => runSoon(() => void check(linkedCode)), [linkedCode, check]);

  const facts = result?.valid
    ? [
        ["Name", result.learnerName],
        ["Course", result.courseTitle],
        ["Program", result.programName],
        ["Date", result.issuedAt ? formatDate(result.issuedAt) : ""],
        ["Code", result.verificationCode],
      ].filter(([, value]) => value)
    : [];

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void check(code);
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <FormField id="certificate-code" label="Certificate code" className="flex-1">
          <Input
            id="certificate-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            required
          />
        </FormField>
        <PrimaryButton type="submit" loading={checking}>
          Check
        </PrimaryButton>
      </form>

      <div aria-live="polite">
        {error && <p className="text-sm font-semibold text-[#B91C1C]">{error}</p>}
        {result && (
          <Card className={result.valid ? "border-[#047857]" : "border-[#B91C1C]"}>
            <CardContent className="space-y-4 p-5">
              <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#14265B]">
                {result.valid ? (
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-[#047857]" />
                ) : (
                  <XCircle className="h-6 w-6 shrink-0 text-[#B91C1C]" />
                )}
                {result.valid ? "This certificate is real" : "We did not find this certificate"}
              </h2>
              {result.valid ? (
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
                  {facts.map(([label, value]) => (
                    <React.Fragment key={label}>
                      <dt className="text-sm text-[#64748B]">{label}</dt>
                      <dd className="-mt-3 break-words text-sm font-semibold text-[#14265B] sm:mt-0">
                        {value}
                      </dd>
                    </React.Fragment>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-[#64748B]">
                  Check that every letter and number of the code is right. If it still does not
                  work, contact us before you trust the certificate.
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function CertificatesPage() {
  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[720px] space-y-8 px-4 sm:px-6">
        <PageHeader
          title="Check a certificate"
          description="Write the code from a Songa Scholars Foundation certificate to see who earned it and for which course."
        />
        <React.Suspense fallback={null}>
          <CertificateCheck />
        </React.Suspense>
      </div>
    </main>
  );
}
