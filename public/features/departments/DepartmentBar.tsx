"use client";

import { usePathname } from "next/navigation";
import { useDepartment } from "@/features/departments/useDepartment";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";

/** Pages about all of Songa, where choosing a department would change nothing. */
const SHARED_PAGES = new Set([
  "activity",
  "audit",
  "backup",
  "chats",
  "content",
  "messages",
  "notifications",
  "organization",
  "profile",
  "roles",
  "settings",
  "website",
]);

export function DepartmentBar() {
  const { id, programs, isAdmin } = useDepartment();
  const setDepartmentId = useDemoStore((s) => s.setDepartmentId);
  const page = usePathname()?.split("/")[2] ?? "";
  if (!isAdmin || programs.length < 2 || SHARED_PAGES.has(page)) return null;

  const choices = [
    { id: null, label: programs.length === 2 ? "Both departments" : "All departments" },
    ...programs.map((p) => ({ id: p.id, label: p.shortName || p.name })),
  ];
  return (
    <div
      role="group"
      aria-label="Choose a department"
      className="no-print mb-4 flex flex-wrap items-center gap-2 rounded-[10px] border border-[#E5E7EB] bg-white p-2"
    >
      <span className="px-1 text-sm font-semibold text-[#14265B]">Show</span>
      {choices.map((c) => {
        const active = c.id === id;
        return (
          <button
            key={c.id ?? "all"}
            type="button"
            aria-pressed={active}
            onClick={() => setDepartmentId(c.id)}
            className={cn(
              "min-h-10 rounded-[8px] px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF863E]",
              active ? "bg-[#14265B] text-white" : "text-[#14265B] hover:bg-[#14265B]/10"
            )}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}
