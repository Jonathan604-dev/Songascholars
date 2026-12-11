import { cn } from "@/lib/utils/cn";

export interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  numberBadge?: string | number;
  align?: "left" | "center";
  tone?: "dark" | "light";
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  numberBadge,
  align = "left",
  tone = "dark",
  className,
}: SectionHeadingProps) {
  const isCentered = align === "center";
  const isLight = tone === "light";

  return (
    <div
      className={cn(
        "space-y-3",
        isCentered ? "mx-auto max-w-2xl text-center" : "max-w-3xl text-left",
        className
      )}
    >
      <div
        className={cn(
          "flex items-center gap-3",
          isCentered ? "justify-center" : "justify-start"
        )}
      >
        {numberBadge !== undefined && (
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] bg-[#14265B] text-sm font-bold text-[#EF863E]"
          >
            {numberBadge}
          </span>
        )}
        {eyebrow && (
          <span
            className={cn(
              "text-xs font-bold tracking-widest uppercase",
              isLight ? "text-[#FDEEE3]" : "text-[#14265B]"
            )}
          >
            {eyebrow}
          </span>
        )}
      </div>
      <h2
        className={cn(
          "font-serif text-2xl font-bold sm:text-3xl",
          isLight ? "text-white" : "text-[#14265B]"
        )}
      >
        {title}
      </h2>
      <div
        aria-hidden="true"
        className={cn(
          "h-[3px] w-12 rounded-full bg-[#EF863E]",
          isCentered ? "mx-auto" : ""
        )}
      />
      {description && (
        <p
          className={cn(
            "text-base",
            isLight ? "text-white/85" : "text-[#64748B]"
          )}
        >
          {description}
        </p>
      )}
    </div>
  );
}
