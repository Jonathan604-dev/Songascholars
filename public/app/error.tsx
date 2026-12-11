"use client";

import Link from "next/link";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-[#F5F6FA] px-6 py-16 text-center"
    >
      <p className="text-xs font-bold tracking-widest text-[#B91C1C] uppercase">
        Unexpected Error
      </p>
      <h1 className="mt-2 font-serif text-3xl font-bold text-[#14265B]">
        Something went wrong
      </h1>
      <p className="mt-3 max-w-md text-sm text-[#64748B]">
        {error.message || "An unexpected client error occurred."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <PrimaryButton onClick={() => reset()}>Try again</PrimaryButton>
        <SecondaryButton asChild>
          <Link href="/">Return Home</Link>
        </SecondaryButton>
      </div>
    </main>
  );
}
