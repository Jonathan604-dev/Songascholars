"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { siteConfig } from "@/lib/config/site.config";
import { cn } from "@/lib/utils/cn";

export function PublicHeader() {
  const pathname = usePathname() || "/";
  const [compact, setCompact] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm transition-all duration-150",
        compact ? "py-2 shadow-sm" : "py-3.5"
      )}
    >
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
        <Logo variant="full" tone="dark" href="/" />

        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
          {siteConfig.headerNav.map((item) => {
            const active = isActive(item.href);
            if (item.children) {
              return (
                <DropdownMenu key={item.href}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "inline-flex items-center gap-1 rounded-[8px] px-3 py-2 text-sm font-bold transition-colors hover:bg-[#E6EAF4] hover:text-[#14265B] cursor-pointer",
                        active
                          ? "text-[#14265B] underline decoration-[#EF863E] decoration-2 underline-offset-8"
                          : "text-[#1E293B]"
                      )}
                    >
                      <span>{item.label}</span>
                      <ChevronDown className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-72 p-2">
                    {item.children.map((child) => (
                      <DropdownMenuItem key={child.href} asChild>
                        <Link
                          href={child.href}
                          className="flex flex-col items-start gap-0.5 py-2"
                        >
                          <span className="font-bold text-[#14265B]">
                            {child.label}
                          </span>
                          {child.description && (
                            <span className="text-xs text-[#64748B]">
                              {child.description}
                            </span>
                          )}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-[8px] px-3 py-2 text-sm font-bold transition-colors hover:bg-[#E6EAF4] hover:text-[#14265B]",
                  active
                    ? "text-[#14265B] underline decoration-[#EF863E] decoration-2 underline-offset-8"
                    : "text-[#1E293B]"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <SecondaryButton size="sm" asChild>
            <Link href="/login">Login</Link>
          </SecondaryButton>
          <PrimaryButton size="sm" asChild>
            <Link href="/opportunities">Apply Now</Link>
          </PrimaryButton>
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
          className="lg:hidden"
        >
          <Menu className="h-5 w-5 text-[#14265B]" />
        </Button>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="right" className="w-full max-w-xs p-5">
          <SheetHeader className="text-left border-b border-[#E5E7EB] pb-4">
            <SheetTitle>
              <Logo variant="full" tone="dark" />
            </SheetTitle>
          </SheetHeader>
          <nav aria-label="Mobile navigation" className="mt-4 flex flex-1 flex-col gap-1 overflow-y-auto">
            {siteConfig.headerNav.map((item) => (
              <div key={item.href} className="space-y-1">
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "block rounded-[8px] px-3 py-2.5 text-base font-bold",
                    isActive(item.href)
                      ? "bg-[#E6EAF4] text-[#14265B] border-l-4 border-[#EF863E]"
                      : "text-[#1E293B] hover:bg-[#F5F6FA]"
                  )}
                >
                  {item.label}
                </Link>
                {item.children && (
                  <div className="ml-4 space-y-1 border-l border-[#E5E7EB] pl-3">
                    {item.children.map((child) => (
                      <Link
                        key={child.href}
                        href={child.href}
                        onClick={() => setMobileOpen(false)}
                        className="block rounded-[8px] px-2.5 py-2 text-sm font-medium text-[#64748B] hover:text-[#14265B]"
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
          <div className="mt-6 grid gap-2 border-t border-[#E5E7EB] pt-4">
            <SecondaryButton asChild>
              <Link href="/login" onClick={() => setMobileOpen(false)}>
                Login
              </Link>
            </SecondaryButton>
            <PrimaryButton asChild>
              <Link href="/opportunities" onClick={() => setMobileOpen(false)}>
                Apply Now
              </Link>
            </PrimaryButton>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
