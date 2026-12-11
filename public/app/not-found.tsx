import Link from "next/link";
import { Logo } from "@/components/shared/Logo";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";

export default function NotFoundPage() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-[#F5F6FA] px-6 py-16 text-center"
    >
      <Logo variant="mark" tone="dark" className="mb-6" />
      <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
        404 · Page not found
      </p>
      <h1 className="mt-2 font-serif text-3xl font-bold text-[#14265B]">
        We could not find that page
      </h1>
      <p className="mt-3 max-w-md text-sm text-[#64748B]">
        The page you requested may have moved or does not exist in this
        demonstration workspace.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <PrimaryButton asChild>
          <Link href="/">Return Home</Link>
        </PrimaryButton>
        <SecondaryButton asChild>
          <Link href="/contact">Contact Songa</Link>
        </SecondaryButton>
      </div>
    </main>
  );
}
