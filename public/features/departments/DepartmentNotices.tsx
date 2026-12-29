"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import {
  departmentsOf,
  needsDepartment,
  worksInDepartment,
} from "@/features/departments/department-scope";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { User } from "@/types";

const BOX =
  "mb-4 flex flex-wrap items-center gap-3 rounded-[10px] border border-[#EF863E]/50 bg-[#FDEEE3] p-4 text-sm text-[#14265B]";

function useWorkspaceReady() {
  return useDemoStore((s) => Boolean(s.session) && s.workspaceUserId === s.session?.userId);
}

/** Tells an administrator which staff still have no department. */
export function StaffWithoutDepartment({
  teamHref,
  onChoose,
}: {
  teamHref?: string;
  onChoose?: (user: User) => void;
}) {
  const db = useDemoStore((s) => s.db);
  const ready = useWorkspaceReady();
  const missing = db.users.filter((u) => needsDepartment(db, u));
  if (!ready || missing.length === 0) return null;
  return (
    <div role="status" className={BOX}>
      <TriangleAlert className="h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {missing.length === 1
            ? "1 staff member has no department yet"
            : `${missing.length} staff members have no department yet`}
        </p>
        <p>They cannot see any courses or students until you choose a department for them.</p>
        {onChoose && (
          <div className="mt-2 flex flex-wrap gap-2">
            {missing.map((u) => (
              <Button key={u.id} type="button" size="sm" variant="outline" onClick={() => onChoose(u)}>
                {u.firstName} {u.lastName}
              </Button>
            ))}
          </div>
        )}
      </div>
      {teamHref && (
        <Button asChild size="sm">
          <Link href={teamHref}>Choose departments</Link>
        </Button>
      )}
    </div>
  );
}

/** Tells a staff member that they are not in a department yet. */
export function MyDepartmentNotice() {
  const db = useDemoStore((s) => s.db);
  const user = useDemoStore((s) => getActiveDemoUser(s));
  const ready = useWorkspaceReady();
  if (!ready || !user || !needsDepartment(db, user)) return null;
  return (
    <div role="status" className={BOX}>
      <TriangleAlert className="h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">You are not in a department yet</p>
        <p>Ask an administrator to choose your department. Your courses and students will then show here.</p>
      </div>
    </div>
  );
}

/** The departments of one staff member, as labels in a list. */
export function DepartmentBadges({ user }: { user: User }) {
  const db = useDemoStore((s) => s.db);
  const departments = worksInDepartment(user.role) ? departmentsOf(db, user) : [];
  if (departments.length > 0) {
    return (
      <div className="flex flex-wrap gap-1">
        {departments.map((p) => (
          <Badge key={p.id} variant="neutral">
            {p.shortName || p.name}
          </Badge>
        ))}
      </div>
    );
  }
  return needsDepartment(db, user) ? (
    <Badge variant="orange">No department yet</Badge>
  ) : (
    <span className="text-xs text-[#64748B]">All of Songa</span>
  );
}
