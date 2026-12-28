"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Calendar,
  ClipboardList,
  Compass,
  FileText,
  Home,
  Mail,
  Menu,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { cn } from "@/lib/utils/cn";

const HOME = { label: "Home", href: "/applicant", icon: Home };
const WITH_COURSE = [
  HOME,
  { label: "Courses", href: "/applicant/my-courses", icon: BookOpen },
  { label: "Tasks", href: "/applicant/assignments", icon: ClipboardList },
  { label: "Classes", href: "/applicant/sessions", icon: Calendar },
];
const WITHOUT_COURSE = [
  HOME,
  { label: "Courses", href: "/applicant/courses", icon: Compass },
  { label: "Applied", href: "/applicant/applications", icon: FileText },
  { label: "Messages", href: "/applicant/messages", icon: Mail },
];

const itemClass =
  "flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 text-xs font-semibold";
const quietClass = "text-[#64748B] dark:text-slate-400";

/** The pages a learner uses most, in reach of the thumb on phones and small tablets. */
export function LearnerBottomNav({
  hasCourse,
  onOpenMenu,
}: {
  hasCourse: boolean;
  onOpenMenu: () => void;
}) {
  const pathname = usePathname() || "/";
  const { t } = useLanguage();
  return (
    <nav
      aria-label="Quick menu"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E7EB] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden dark:border-slate-800"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {(hasCourse ? WITH_COURSE : WITHOUT_COURSE).map(({ label, href, icon: Icon }) => {
          const active =
            pathname === href || (href !== HOME.href && pathname.startsWith(`${href}/`));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(itemClass, active ? "text-[#C26227]" : quietClass)}
              >
                <Icon className="h-5 w-5" />
                {t(label)}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onOpenMenu} className={cn(itemClass, quietClass)}>
            <Menu className="h-5 w-5" />
            {t("Menu")}
          </button>
        </li>
      </ul>
    </nav>
  );
}
