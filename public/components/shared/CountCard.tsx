import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const TONES = {
  navy: ["border-t-[#14265B]", "text-[#14265B]", "bg-[#EEF2FF] text-[#14265B]"],
  green: ["border-t-[#047857]", "text-[#047857]", "bg-[#ECFDF5] text-[#047857]"],
  orange: ["border-t-[#EF863E]", "text-[#C26227]", "bg-[#FFF3EB] text-[#C26227]"],
  blue: ["border-t-[#2563EB]", "text-[#1D4ED8]", "bg-[#EFF6FF] text-[#1D4ED8]"],
  red: ["border-t-[#B91C1C]", "text-[#B91C1C]", "bg-[#FEF2F2] text-[#B91C1C]"],
} as const;

/** One counted number with its name. */
export function CountCard({
  label,
  value,
  note,
  tone = "navy",
  icon: Icon,
}: {
  label: string;
  value: number | string;
  note?: string;
  tone?: keyof typeof TONES;
  icon: LucideIcon;
}) {
  const [border, text, box] = TONES[tone];
  return (
    <Card className={`border-t-4 ${border}`}>
      <CardContent className="flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="min-w-0">
          <p className="break-words text-[11px] font-bold sm:uppercase sm:tracking-wider text-[#64748B]">{label}</p>
          <p className={`mt-1 font-serif text-2xl font-bold sm:text-3xl ${text}`}>{value}</p>
          {note && <p className="mt-1 text-xs text-[#64748B]">{note}</p>}
        </div>
        <span className={`flex h-8 w-8 shrink-0 max-[359px]:hidden sm:h-10 sm:w-10 items-center justify-center rounded-[10px] ${box}`}>
          <Icon className="h-5 w-5" />
        </span>
      </CardContent>
    </Card>
  );
}
