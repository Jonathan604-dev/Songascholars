import { LoadingState } from "@/components/shared/States";

export default function GlobalLoading() {
  return (
    <main id="main-content" className="mx-auto max-w-[1280px] px-6 py-12">
      <LoadingState variant="cards" rows={6} />
    </main>
  );
}
