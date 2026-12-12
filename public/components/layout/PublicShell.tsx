"use client";

import Link from "next/link";
import { SongaAgentWidget } from "@/components/agent/SongaAgentWidget";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { useDemoStore } from "@/lib/store/demo-store";

export function PublicShell({ children }: { children: React.ReactNode }) {
  const announcementBar = useDemoStore(
    (s) => s.db.publicContent.announcementBar
  );

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {announcementBar.enabled && (
        <div className="bg-[#14265B] px-4 py-2 text-center text-xs sm:text-sm text-white">
          <span>{announcementBar.text} </span>
          {announcementBar.linkHref && (
            <Link
              href={announcementBar.linkHref}
              className="font-bold text-[#EF863E] underline underline-offset-4"
            >
              {announcementBar.linkLabel || "Learn more"}
            </Link>
          )}
        </div>
      )}
      <PublicHeader />
      <div className="flex-1">{children}</div>
      <PublicFooter />
      <SongaAgentWidget />
    </div>
  );
}
