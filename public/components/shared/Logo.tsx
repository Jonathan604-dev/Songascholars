import Image from "next/image";
import Link from "next/link";
import { brandConfig } from "@/lib/config/brand.config";
import { cn } from "@/lib/utils/cn";

export interface LogoProps {
  variant?: "full" | "mark";
  tone?: "dark" | "light";
  subBrand?: "leadership-academy" | "girls-initiative";
  href?: string;
  className?: string;
}

export function Logo({
  variant = "full",
  tone = "dark",
  subBrand,
  href,
  className,
}: LogoProps) {
  const isLight = tone === "light";

  const subBrandName =
    subBrand === "leadership-academy"
      ? "Songa Leadership Academy"
      : subBrand === "girls-initiative"
        ? "Songa Girls Initiative"
        : null;

  const imgBoxClass = isLight
    ? "rounded-[8px] bg-white px-2 py-1 shadow-xs"
    : "";

  const content = subBrandName ? (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <span className={cn("inline-flex shrink-0 items-center", imgBoxClass)}>
        <Image
          src={brandConfig.logos.officialPng}
          alt={`${subBrandName} logo`}
          width={44}
          height={44}
          className="h-10 w-auto object-contain"
        />
      </span>
      <span className="flex flex-col leading-tight">
        <span
          className={cn(
            "font-serif text-base font-bold",
            isLight ? "text-white" : "text-[#14265B]"
          )}
        >
          {subBrandName}
        </span>
        <span
          className={cn(
            "text-[11px] font-semibold tracking-wider uppercase",
            isLight ? "text-[#FDEEE3]" : "text-[#64748B]"
          )}
        >
          Songa Scholars Foundation
        </span>
      </span>
    </span>
  ) : (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className={cn("inline-flex shrink-0 items-center", imgBoxClass)}>
        <Image
          src={brandConfig.logos.officialPng}
          alt={brandConfig.organizationName}
          width={variant === "mark" ? 40 : 148}
          height={44}
          className={cn(
            variant === "mark" ? "h-9 w-9 object-contain" : "h-10 w-auto object-contain"
          )}
        />
      </span>
      {variant === "full" && (
        <span className="hidden sm:flex flex-col leading-tight">
          <span
            className={cn(
              "font-serif text-sm font-bold tracking-tight",
              isLight ? "text-white" : "text-[#14265B]"
            )}
          >
            Songa Scholars
          </span>
          <span
            className={cn(
              "text-[10px] font-bold tracking-[0.18em] uppercase",
              isLight ? "text-[#EF863E]" : "text-[#D9702A]"
            )}
          >
            Foundation
          </span>
        </span>
      )}
    </span>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label={subBrandName ?? brandConfig.organizationName}
        className="inline-flex items-center rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF863E]"
      >
        {content}
      </Link>
    );
  }

  return content;
}
