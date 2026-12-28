"use client";

import { toast } from "sonner";
import * as React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

export interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
  typedConfirmationText?: string;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  typedConfirmationText,
  onConfirm,
}: ConfirmationDialogProps) {
  const { t } = useLanguage();
  const [typed, setTyped] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setTyped("");
    }
    onOpenChange(nextOpen);
  };

  const isMatched = typedConfirmationText
    ? typed.trim() === typedConfirmationText
    : true;

  const handleConfirm = async () => {
    if (!isMatched || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
      handleOpenChange(false);
    } catch (err) {
      // Keep the dialog open so the user can retry or cancel
      toast.error(err instanceof Error && err.message ? err.message : t("Something went wrong. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        {typedConfirmationText && (
          <div className="my-2 space-y-2">
            <Label htmlFor="typed-confirmation-input">
              {t("Type")}{" "}<span className="font-mono text-[#B91C1C]">{typedConfirmationText}</span>{" "}{t("to confirm")}
            </Label>
            <Input
              id="typed-confirmation-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={typedConfirmationText}
              autoComplete="off"
            />
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>
            {t(cancelLabel)}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={!isMatched || submitting}
            onClick={(e) => {
              e.preventDefault();
              void handleConfirm();
            }}
            className={cn(
              buttonVariants({
                variant: variant === "destructive" ? "destructive" : "default",
              })
            )}
          >
            {submitting ? t("Working...") : t(confirmLabel)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
