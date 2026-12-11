"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, ShieldAlert, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { siteConfig } from "@/lib/config/site.config";
import { getDashboardBaseRoute } from "@/lib/config/roles.config";
import { DEMO_ACCOUNTS_LIST } from "@/lib/mock-data/users";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";

export function DemoRoleSwitcher() {
  const router = useRouter();
  const state = useDemoStore();
  const activeUser = getActiveDemoUser(state);
  const open = useDemoStore((s) => s.roleSwitcherOpen);
  const setOpen = useDemoStore((s) => s.setRoleSwitcherOpen);
  const [resetConfirmOpen, setResetConfirmOpen] = React.useState(false);

  if (!siteConfig.demoMode) return null;

  return (
    <>
      <div className="no-print fixed bottom-4 left-4 z-40">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              type="button"
              variant="primaryDark"
              size="sm"
              className="border-2 border-[#EF863E] shadow-lg"
            >
              <UserCog className="h-4 w-4 text-[#EF863E]" />
              <span>Demo: switch role</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-full max-w-md overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-[#EF863E]" />
                <span>Demo Role Switcher</span>
              </SheetTitle>
              <SheetDescription className="rounded-[8px] bg-[#FDEEE3] p-2.5 text-xs font-bold text-[#14265B]">
                Demo permission simulation – not production security.
              </SheetDescription>
            </SheetHeader>

            <div className="mt-4 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-bold tracking-wider text-[#64748B] uppercase">
                  Ten Demo Accounts (Fictional People)
                </p>
                <div className="space-y-1.5">
                  {DEMO_ACCOUNTS_LIST.map((acc) => {
                    const isCurrent = activeUser?.id === acc.userId;
                    return (
                      <button
                        key={acc.userId}
                        type="button"
                        onClick={() => {
                          state.switchDemoRole(acc.role, acc.userId);
                          setOpen(false);
                          toast.success(
                            `Switched to ${acc.displayName} (${acc.role.replace(/_/g, " ")})`
                          );
                          router.push(getDashboardBaseRoute(acc.role));
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-[10px] border p-2.5 text-left transition-colors hover:bg-[#E6EAF4] cursor-pointer",
                          isCurrent
                            ? "border-[#EF863E] bg-[#FDEEE3]/60"
                            : "border-[#E5E7EB] bg-white"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#14265B]">
                              {acc.displayName}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              Fictional
                            </Badge>
                          </div>
                          <p className="truncate text-xs text-[#64748B]">
                            {acc.assignment}
                          </p>
                        </div>
                        <Badge variant={isCurrent ? "orange" : "default"}>
                          {acc.role.replace(/_/g, " ")}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-[12px] border border-[#E5E7EB] bg-[#F5F6FA] p-4">
                <p className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                  Developer Simulation Controls
                </p>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="sim-err" className="text-sm font-medium text-[#1E293B]">
                    Simulate API errors
                  </label>
                  <Switch
                    id="sim-err"
                    checked={state.simulateError}
                    onCheckedChange={state.setSimulateError}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="sim-slow" className="text-sm font-medium text-[#1E293B]">
                    Simulate slow network
                  </label>
                  <Switch
                    id="sim-slow"
                    checked={state.simulateSlowNetwork}
                    onCheckedChange={state.setSimulateSlowNetwork}
                  />
                </div>

                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => setResetConfirmOpen(true)}
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Reset demo data</span>
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      <ConfirmationDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        variant="destructive"
        title="Reset all demo data?"
        description="This restores the initial Songa demo dataset and logs out of the active demo session."
        confirmLabel="Reset demo data"
        onConfirm={() => {
          state.resetDemoData();
          setOpen(false);
          toast.success("Demo dataset restored to initial seed.");
          router.push("/login");
        }}
      />
    </>
  );
}
