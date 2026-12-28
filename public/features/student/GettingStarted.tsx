"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent } from "@/components/ui/card";
import {
  applicationAction,
  applicationHref,
} from "@/features/student/course-application";
import type { StudentApplicationItem } from "@/features/student/useStudentWorkspace";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

const STEPS = ["Choose a course", "Send your application", "Start learning"];

/** The application that matters most: one that needs the learner first, then the newest. */
function mainApplication(applications: StudentApplicationItem[]) {
  const going = applications.filter((a) => a.status !== "withdrawn" && a.status !== "rejected");
  return (
    going.find((a) => a.status === "information_required") ??
    going.find((a) => a.status === "accepted" || a.status === "enrolled") ??
    going.find((a) => a.status !== "draft") ??
    going[0]
  );
}

export function messageFor(
  application: StudentApplicationItem | undefined,
  lastWasRejected = false
): string {
  if (!application) {
    return lastWasRejected
      ? "Your last application was not accepted. You can apply for another course."
      : "Look at the open courses and choose one that fits you.";
  }
  const title = application.opportunityTitle;
  switch (application.status) {
    case "draft":
      return `Your application for ${title} is not sent yet.`;
    case "information_required":
      return `The team needs more information about your application for ${title}.`;
    case "waitlisted":
      return `You are on the waiting list for ${title}. We will tell you if a place opens.`;
    case "accepted":
    case "enrolled":
      return `You are accepted for ${title}. The team will add you to your class soon.`;
    default:
      return `The team is reading your application for ${title}. We will tell you the answer here.`;
  }
}

/** Shown on the dashboard until the learner has a course. */
export function GettingStarted({ applications }: { applications: StudentApplicationItem[] }) {
  const { t } = useLanguage();
  const application = mainApplication(applications);
  const waiting =
    application && application.status !== "draft" && application.status !== "information_required";
  const current = !application ? 0 : waiting ? 2 : 1;

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <h3 className="font-serif text-lg font-bold text-[#14265B]">{t("How to start")}</h3>
        <ol className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step}
              aria-current={index === current ? "step" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-[10px] border p-3 text-sm font-semibold text-[#14265B]",
                index === current ? "border-[#EF863E]" : "border-[#E5E7EB]"
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white",
                  index < current
                    ? "bg-[#047857]"
                    : index === current
                      ? "bg-[#C26227]"
                      : "bg-[#64748B]"
                )}
              >
                {index < current ? <Check className="h-4 w-4" aria-label={t("Done")} /> : index + 1}
              </span>
              {t(step)}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#475569]">
            {t(messageFor(
              application,
              applications.some((a) => a.status === "rejected")
            ))}
          </p>
          <PrimaryButton size="sm" asChild>
            <Link href={application ? applicationHref(application) : "/applicant/courses"}>
              <span>{application ? t(applicationAction(application)) : t("Browse Courses")}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </PrimaryButton>
        </div>
      </CardContent>
    </Card>
  );
}
