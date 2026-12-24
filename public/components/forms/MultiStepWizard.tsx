"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { cn } from "@/lib/utils/cn";

export interface WizardStep {
  id: string;
  title: string;
  description?: string;
}

export interface MultiStepWizardProps {
  steps: WizardStep[];
  currentStep: number;
  onStepChange: (stepIndex: number) => void;
  onValidateStep?: (stepIndex: number) => Promise<boolean> | boolean;
  onSaveDraft?: () => Promise<void> | void;
  onSubmit?: () => Promise<void> | void;
  submitting?: boolean;
  submitLabel?: string;
  children: React.ReactNode;
}

export function MultiStepWizard({
  steps,
  currentStep,
  onStepChange,
  onValidateStep,
  onSaveDraft,
  onSubmit,
  submitting,
  submitLabel = "Submit",
  children,
}: MultiStepWizardProps) {
  const isFirst = currentStep === 0;
  const isLast = currentStep === steps.length - 1;

  const handleNext = async () => {
    if (onValidateStep) {
      const ok = await onValidateStep(currentStep);
      if (!ok) return;
    }
    if (!isLast) {
      onStepChange(currentStep + 1);
    }
  };

  return (
    <div className="space-y-6">
      <nav aria-label="Progress steps">
        <div className="sm:hidden">
          <p className="text-sm font-bold text-[#14265B]">
            Step {currentStep + 1} of {steps.length}: {steps[currentStep]?.title}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E5E7EB]">
            <div
              className="h-full rounded-full bg-[#EF863E]"
              style={{ width: `${((currentStep + 1) / steps.length) * 100}%` }}
            />
          </div>
        </div>
        <ol className="hidden gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {steps.map((step, idx) => {
            const done = idx < currentStep;
            const active = idx === currentStep;
            return (
              <li
                key={step.id}
                className={cn(
                  "flex items-center gap-2.5 rounded-[10px] border p-2.5 text-xs transition-colors",
                  active
                    ? "border-[#EF863E] bg-[#FDEEE3] text-[#14265B]"
                    : done
                      ? "border-[#14265B]/30 bg-[#E6EAF4] text-[#14265B]"
                      : "border-[#E5E7EB] bg-white text-[#64748B]"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-bold",
                    active
                      ? "bg-[#14265B] text-[#EF863E]"
                      : done
                        ? "bg-[#15803D] text-white"
                        : "bg-[#F5F6FA] text-[#64748B]"
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>
                <span className="font-bold leading-tight">{step.title}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 sm:p-6 shadow-sm">
        {children}
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 max-sm:*:flex-1">
          <Button
            type="button"
            variant="outline"
            disabled={isFirst}
            onClick={() => onStepChange(Math.max(0, currentStep - 1))}
          >
            Back
          </Button>
          {onSaveDraft && (
            <Button type="button" variant="secondary" onClick={onSaveDraft}>
              Save draft
            </Button>
          )}
        </div>

        {isLast ? (
          <PrimaryButton
            type="button"
            loading={submitting}
            onClick={() => onSubmit?.()}
          >
            {submitLabel}
          </PrimaryButton>
        ) : (
          <PrimaryButton type="button" onClick={() => void handleNext()}>
            Continue
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}
