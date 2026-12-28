"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { livePublicApi } from "@/lib/api/live-services";

function UnsubscribeContent() {
  const token = useSearchParams().get("token");
  const [state, setState] = React.useState<"ask" | "saving" | "done">("ask");
  const [error, setError] = React.useState<string | null>(null);

  // A button, not automatic: email scanners open links and would unsubscribe people.
  const handleUnsubscribe = async () => {
    if (!token) return;
    setState("saving");
    setError(null);
    try {
      await livePublicApi.unsubscribeNewsletter(token);
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unsubscribe. Please try again.");
      setState("ask");
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          {state === "done" ? "You are unsubscribed" : "Stop the newsletter?"}
        </h1>
        <p className="text-sm text-[#64748B]">
          {state === "done"
            ? "You will not receive our newsletter anymore. You can subscribe again on our website at any time."
            : token
              ? "You will not receive the Songa Scholars Foundation newsletter anymore. Emails about your account still arrive."
              : "This link is not complete. Please open it again from the email."}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[12px] border border-[#B91C1C] bg-[#FEE2E2] p-4 text-sm text-[#B91C1C]"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {state !== "done" && token && (
          <PrimaryButton onClick={() => void handleUnsubscribe()} loading={state === "saving"}>
            Unsubscribe
          </PrimaryButton>
        )}
        <SecondaryButton asChild>
          <Link href="/">Go to the website</Link>
        </SecondaryButton>
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <React.Suspense fallback={<div className="text-sm text-[#64748B]">Loading...</div>}>
      <UnsubscribeContent />
    </React.Suspense>
  );
}
