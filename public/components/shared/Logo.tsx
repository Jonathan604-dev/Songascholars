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

  const src =
    variant === "mark"
      ? isLight
        ? brandConfig.logos.markLight
        : brandConfig.logos.markDark
      : isLight
        ? brandConfig.logos.fullLight
        : brandConfig.logos.fullDark;

  const content = subBrandName ? (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Image
        src={isLight ? brandConfig.logos.markLight : brandConfig.logos.markDark}
        alt={`${subBrandName} mark`}
        width={40}
        height={40}
        className="h-10 w-10 shrink-0"
      />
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
    <Image
      src={src}
      alt={brandConfig.organizationName}
      width={variant === "mark" ? 40 : 196}
      height={48}
      className={cn(
        variant === "mark" ? "h-10 w-10" : "h-11 w-auto",
        "shrink-0",
        className
      )}
    />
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
