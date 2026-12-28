"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useDemoStore } from "@/lib/store/demo-store";

/** Chooses the courses a student must finish before joining this one. */
export function RequiredCoursesPicker({
  courseId,
  value,
  onChange,
}: {
  courseId?: string;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const opportunities = useDemoStore((s) => s.db.opportunities);
  const courses = opportunities.filter((o) => o.id !== courseId);
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-semibold text-[#14265B]">Courses to finish first (optional)</legend>
      <p className="text-xs text-[#64748B]">
        Students cannot join or apply until they finish the courses you choose here.
      </p>
      {courses.length === 0 ? (
        <p className="text-xs text-[#64748B]">There are no other courses yet.</p>
      ) : (
        <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-[8px] border border-[#E5E7EB] p-2">
          {courses.map((c) => (
            <label key={c.id} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={value.includes(c.id)}
                onCheckedChange={(on) =>
                  onChange(on === true ? [...value, c.id] : value.filter((id) => id !== c.id))
                }
              />
              <span className="min-w-0 break-words">{c.title}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
