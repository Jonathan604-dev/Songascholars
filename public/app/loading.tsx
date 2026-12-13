export default function GlobalLoading() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="fixed inset-x-0 top-0 z-50 h-1 bg-[#14265B]/15 overflow-hidden"
    >
      <div className="h-full w-1/2 bg-[#EF863E] animate-pulse" />
    </div>
  );
}
