"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/shared/Logo";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { NotifyMeDialog } from "@/components/public/PublicCards";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Cohort, Opportunity, ProgramActivity } from "@/types";

export interface ProgramCourseShowcaseProps {
  programSlug: "leadership-academy" | "girls-initiative";
  defaultTitle: string;
  breadcrumbLabel: string;
  coursesHeadingTitle: string;
  coursesHeadingDescription: string;
  heroExtraAction?: React.ReactNode;
  highlightSection?: React.ReactNode;
}

/**
 * Shared public program course catalog with compact 3-column cards, full-detail
 * course inspection dialog, 2027 planned listings, and account-first Apply flow.
 */
export function ProgramCourseShowcase({
  programSlug,
  defaultTitle,
  breadcrumbLabel,
  coursesHeadingTitle,
  coursesHeadingDescription,
  heroExtraAction,
  highlightSection,
}: ProgramCourseShowcaseProps) {
  const router = useRouter();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { programs, activities, cohorts, opportunities } = state.db;

  const [fallbackNow] = React.useState(() => Date.now());
  const [detailCourse, setDetailCourse] = React.useState<Opportunity | null>(
    null
  );
  const [notifyOpp, setNotifyOpp] = React.useState<Opportunity | null>(null);
  const [applyPromptOpp, setApplyPromptOpp] =
    React.useState<Opportunity | null>(null);

  const program = programs.find((p) => p.slug === programSlug);
  const progActivities = activities.filter(
    (a) => a.programId === program?.id
  );
  const progOpportunities = opportunities.filter(
    (o) => o.programId === program?.id && o.status !== "draft"
  );

  // Convert active/planned non-enterprise activities without an explicit
  // opportunity into course cards so every posted track appears cleanly.
  const linkedActivityIds = new Set(
    progOpportunities.map((o) => o.activityId)
  );
  const unlinkedActivities: Opportunity[] = progActivities
    .filter(
      (act) =>
        !linkedActivityIds.has(act.id) && act.type !== "social_enterprise"
    )
    .map((act) => ({
      id: `activity-${act.id}`,
      slug: act.id,
      title: act.name,
      programId: act.programId,
      activityId: act.id,
      category:
        act.type === "bootcamp"
          ? "Bootcamp"
          : act.type === "school_sessions"
            ? "School Session"
            : act.type === "training"
              ? "Training"
              : "Course",
      summary: act.description,
      description: act.description,
      eligibility: [
        programSlug === "girls-initiative"
          ? "Girls and young women aged 15–35"
          : "Young men and women aged 15–35",
      ],
      benefits: [
        "Practical skills training and structured preparation",
        "Mentorship support and peer community",
      ],
      requirements: [`Completed ${defaultTitle} application`],
      ageMin: 15,
      ageMax: 35,
      genderFocus: programSlug === "girls-initiative" ? "female" : "all",
      location: "Kigali, Rwanda",
      mode: "in_person",
      opensAt: new Date(fallbackNow).toISOString(),
      deadline: new Date(fallbackNow + 30 * 86400000).toISOString(),
      status: act.status === "planned" ? "coming_soon" : "open",
      isDemo: true,
    }));

  const allCourseOfferings = [...progOpportunities, ...unlinkedActivities];
  const openCourses = allCourseOfferings.filter(
    (o) => o.status === "open" || o.status === "closing_soon"
  );
  const plannedCourses = allCourseOfferings.filter(
    (o) => o.status === "coming_soon"
  );
  const closedCourses = allCourseOfferings.filter((o) => o.status === "closed");

  const getApplyPath = (opp: Opportunity) => {
    const isSyntheticActivity = opp.id.startsWith("activity-");
    return isSyntheticActivity
      ? `/applicant/applications/new?programId=${opp.programId}`
      : `/applicant/applications/new?opportunityId=${opp.id}&programId=${opp.programId}`;
  };

  const handleApplyClick = (opp: Opportunity) => {
    const targetPath = getApplyPath(opp);
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(targetPath)}`);
      return;
    }
    if (user.role === "applicant" || user.role === "participant") {
      router.push(targetPath);
      return;
    }
    setApplyPromptOpp(opp);
  };

  const handleSwitchToApplicantAndApply = () => {
    if (!applyPromptOpp) return;
    const targetPath = getApplyPath(applyPromptOpp);
    const demoApplicantId =
      programSlug === "girls-initiative"
        ? "usr_demo_applicant"
        : "usr_demo_applicant";
    state.switchDemoRole("applicant", demoApplicantId);
    setApplyPromptOpp(null);
    toast.success("Switched to Applicant session. Opening course application.");
    router.push(targetPath);
  };

  const handleSignOutAndAuth = (mode: "login" | "register") => {
    if (!applyPromptOpp) return;
    const targetPath = getApplyPath(applyPromptOpp);
    state.setSession(null);
    setApplyPromptOpp(null);
    router.push(`/${mode}?next=${encodeURIComponent(targetPath)}`);
  };

  const renderCompactCourseCard = (opp: Opportunity) => {
    const isPlanned = opp.status === "coming_soon";
    const isClosed = opp.status === "closed";

    return (
      <Card
        key={opp.id}
        className={
          isPlanned
            ? "flex h-full flex-col justify-between overflow-hidden border border-[#EF863E] bg-[#FDEEE3]/40 transition-shadow hover:shadow-md"
            : "flex h-full flex-col justify-between overflow-hidden border-t-4 border-t-[#14265B] transition-shadow hover:shadow-md"
        }
      >
        <button
          type="button"
          onClick={() => setDetailCourse(opp)}
          className="block w-full cursor-pointer text-left focus:outline-none"
        >
          <CoverFlyerBanner src={opp.coverImage} alt={opp.title} size="card" />
        </button>
        <CardHeader className="space-y-2.5 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={isPlanned ? "planned" : opp.status} />
              <Badge variant="orange">{opp.category}</Badge>
            </div>
            <span className="text-xs font-bold text-[#64748B]">
              Ages {opp.ageMin}–{opp.ageMax}
            </span>
          </div>

          <CardTitle className="flex items-start gap-2 text-lg leading-snug text-[#14265B]">
            {isPlanned ? (
              <Sparkles
                className="mt-0.5 h-4 w-4 shrink-0 text-[#D9702A]"
                aria-hidden="true"
              />
            ) : (
              <BookOpen
                className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]"
                aria-hidden="true"
              />
            )}
            <span>{opp.title}</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3 pb-3 text-sm text-[#1E293B]">
          <p className="line-clamp-3 text-[#64748B]">{opp.summary}</p>
          <div className="space-y-1 text-xs text-[#64748B]">
            <p className="flex items-center gap-1.5">
              <MapPin
                className="h-3.5 w-3.5 shrink-0 text-[#EF863E]"
                aria-hidden="true"
              />
              <span>
                {opp.location} ·{" "}
                <span className="capitalize">
                  {opp.mode.replace(/_/g, " ")}
                </span>
              </span>
            </p>
            {!isPlanned && (
              <p className="flex items-center gap-1.5">
                <Clock
                  className="h-3.5 w-3.5 shrink-0 text-[#EF863E]"
                  aria-hidden="true"
                />
                <span>Deadline: {formatDate(opp.deadline)}</span>
              </p>
            )}
          </div>
        </CardContent>

        <CardFooter className="flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-3">
          <SecondaryButton
            type="button"
            size="sm"
            className="flex-1 whitespace-nowrap"
            onClick={() => setDetailCourse(opp)}
          >
            View Details
          </SecondaryButton>
          {isPlanned ? (
            <PrimaryButton
              type="button"
              size="sm"
              className="flex-1 whitespace-nowrap"
              onClick={() => setNotifyOpp(opp)}
            >
              Notify me
            </PrimaryButton>
          ) : isClosed ? (
            <PrimaryButton
              type="button"
              size="sm"
              className="flex-1 whitespace-nowrap"
              disabled
            >
              Closed
            </PrimaryButton>
          ) : (
            <PrimaryButton
              type="button"
              size="sm"
              className="flex-1 whitespace-nowrap"
              onClick={() => handleApplyClick(opp)}
            >
              <span>Apply to Start</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </PrimaryButton>
          )}
        </CardFooter>
      </Card>
    );
  };

  const detailActivity: ProgramActivity | undefined = detailCourse
    ? progActivities.find((a) => a.id === detailCourse.activityId)
    : undefined;
  const detailCohorts: Cohort[] = detailCourse
    ? cohorts.filter(
        (c) =>
          c.activityId === detailCourse.activityId && c.status !== "completed"
      )
    : [];
  const detailIsPlanned = detailCourse?.status === "coming_soon";
  const detailIsClosed = detailCourse?.status === "closed";
  const detailIsSynthetic = detailCourse?.id.startsWith("activity-") ?? false;

  return (
    <main id="main-content">
      {/* Hero */}
      <section className="bg-[#14265B] py-16 text-white">
        <div className="mx-auto max-w-[1280px] space-y-6 px-4 sm:px-6">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Our Programs", href: "/programs" },
              { label: breadcrumbLabel },
            ]}
            className="text-white/75 [&_a]:text-white [&_span]:text-white/90"
          />
          <Logo variant="full" tone="light" subBrand={programSlug} />
          <h1 className="font-serif text-3xl font-bold text-white sm:text-4xl">
            {program?.name ?? defaultTitle}
          </h1>
          <p className="max-w-2xl text-base text-white/90">
            {program?.description}
          </p>
          <p className="text-sm font-bold text-[#EF863E]">
            Mission: {program?.mission}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <PrimaryButton asChild>
              <a href="#courses">
                <span>Browse &amp; Apply to Courses ({openCourses.length})</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </PrimaryButton>
            {plannedCourses.length > 0 && (
              <SecondaryButton tone="light" asChild>
                <a href="#planned-courses">
                  Upcoming 2027 Courses ({plannedCourses.length})
                </a>
              </SecondaryButton>
            )}
            {heroExtraAction}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] space-y-14 px-4 py-12 sm:px-6">
        {/* Compact Course Cards */}
        <section id="courses" className="space-y-6">
          <SectionHeading
            eyebrow="Courses & Cohorts"
            title={coursesHeadingTitle}
            description={coursesHeadingDescription}
          />
          {openCourses.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-sm text-[#64748B]">
                No courses are currently open for applications. Check upcoming
                courses below or browse all opportunities.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {openCourses.map((opp) => renderCompactCourseCard(opp))}
            </div>
          )}
        </section>

        {highlightSection}

        {/* Planned for 2027 Courses */}
        {plannedCourses.length > 0 && (
          <section id="planned-courses" className="space-y-6">
            <SectionHeading
              eyebrow="Planned for 2027"
              title="Upcoming 2027 Courses"
              description="These courses are currently in planning for 2027. Click View Details for full information or register for launch updates."
            />
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {plannedCourses.map((opp) => renderCompactCourseCard(opp))}
            </div>
          </section>
        )}

        {/* Closed Courses if any */}
        {closedCourses.length > 0 && (
          <section className="space-y-6">
            <SectionHeading
              eyebrow="Archive"
              title="Previously Offered Courses"
            />
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {closedCourses.map((opp) => renderCompactCourseCard(opp))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] bg-[#F5F6FA] p-6">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#14265B]">
              Want to explore all Songa Scholars openings?
            </h2>
            <p className="text-sm text-[#64748B]">
              Browse opportunities across both Songa Leadership Academy and
              Songa Girls Initiative.
            </p>
          </div>
          <SecondaryButton asChild>
            <Link href="/opportunities">Browse All Opportunities</Link>
          </SecondaryButton>
        </div>
      </div>

      {/* Full Course Details Modal */}
      <Dialog
        open={Boolean(detailCourse)}
        onOpenChange={(open) => !open && setDetailCourse(null)}
      >
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
          {detailCourse && (
            <div className="space-y-5">
              <CoverFlyerBanner
                src={detailCourse.coverImage}
                alt={detailCourse.title}
                size="modal"
              />
              <DialogHeader className="space-y-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      status={detailIsPlanned ? "planned" : detailCourse.status}
                    />
                    <Badge variant="orange">{detailCourse.category}</Badge>
                    {detailActivity &&
                      detailActivity.name !== detailCourse.title && (
                        <Badge variant="info" className="gap-1">
                          <Layers className="h-3 w-3" aria-hidden="true" />
                          <span>{detailActivity.name}</span>
                        </Badge>
                      )}
                  </div>
                  <span className="text-xs font-bold text-[#64748B]">
                    Ages {detailCourse.ageMin}–{detailCourse.ageMax}
                  </span>
                </div>
                <DialogTitle className="flex items-start gap-2 font-serif text-2xl font-bold text-[#14265B]">
                  {detailIsPlanned ? (
                    <Sparkles
                      className="mt-1 h-5 w-5 shrink-0 text-[#D9702A]"
                      aria-hidden="true"
                    />
                  ) : (
                    <BookOpen
                      className="mt-1 h-5 w-5 shrink-0 text-[#EF863E]"
                      aria-hidden="true"
                    />
                  )}
                  <span>{detailCourse.title}</span>
                </DialogTitle>
                <DialogDescription className="text-sm font-medium text-[#1F3A7A]">
                  {detailCourse.summary}
                </DialogDescription>
              </DialogHeader>

              {detailCourse.description &&
                detailCourse.description !== detailCourse.summary && (
                  <p className="text-sm leading-relaxed text-[#334155]">
                    {detailCourse.description}
                  </p>
                )}

              {/* Key Course Metadata */}
              <div className="grid gap-2.5 rounded-[12px] bg-[#F5F6FA] p-4 text-xs text-[#1E293B] sm:grid-cols-2">
                <p className="flex items-center gap-2">
                  <MapPin
                    className="h-3.5 w-3.5 shrink-0 text-[#EF863E]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Location:</strong> {detailCourse.location} (
                    <span className="capitalize">
                      {detailCourse.mode.replace(/_/g, " ")}
                    </span>
                    )
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Users
                    className="h-3.5 w-3.5 shrink-0 text-[#EF863E]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Participants:</strong>{" "}
                    {detailCourse.genderFocus === "female"
                      ? "Girls & young women"
                      : "Young men & women"}{" "}
                    (Ages {detailCourse.ageMin}–{detailCourse.ageMax})
                  </span>
                </p>
                {!detailIsPlanned && (
                  <>
                    <p className="flex items-center gap-2">
                      <Calendar
                        className="h-3.5 w-3.5 shrink-0 text-[#14265B]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Opens:</strong>{" "}
                        {formatDate(detailCourse.opensAt)}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Clock
                        className="h-3.5 w-3.5 shrink-0 text-[#D9702A]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Deadline:</strong>{" "}
                        {formatDate(detailCourse.deadline)}
                      </span>
                    </p>
                  </>
                )}
                {detailCourse.startDate && (
                  <p className="flex items-center gap-2 sm:col-span-2">
                    <Calendar
                      className="h-3.5 w-3.5 shrink-0 text-[#15803D]"
                      aria-hidden="true"
                    />
                    <span>
                      <strong>Course Start Date:</strong>{" "}
                      {formatDate(detailCourse.startDate)}
                    </span>
                  </p>
                )}
                {detailCohorts.length > 0 && (
                  <p className="flex items-center gap-2 sm:col-span-2">
                    <Layers
                      className="h-3.5 w-3.5 shrink-0 text-[#14265B]"
                      aria-hidden="true"
                    />
                    <span>
                      <strong>Cohorts:</strong>{" "}
                      {detailCohorts
                        .map(
                          (c) =>
                            `${c.name} (${formatDate(c.startDate)} – ${formatDate(c.endDate)})`
                        )
                        .join(" · ")}
                    </span>
                  </p>
                )}
              </div>

              {/* Eligibility, Benefits & Requirements */}
              <div className="grid gap-4 border-t border-[#E5E7EB] pt-4 text-xs sm:grid-cols-3">
                <div className="space-y-1.5">
                  <p className="font-bold tracking-wide text-[#14265B] uppercase">
                    Eligibility
                  </p>
                  {detailCourse.eligibility.length > 0 ? (
                    <ul className="space-y-1 text-[#475569]">
                      {detailCourse.eligibility.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#64748B]">
                      Young Africans aged {detailCourse.ageMin}–
                      {detailCourse.ageMax}.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="font-bold tracking-wide text-[#14265B] uppercase">
                    What You Gain
                  </p>
                  {detailCourse.benefits.length > 0 ? (
                    <ul className="space-y-1 text-[#475569]">
                      {detailCourse.benefits.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF863E]"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#64748B]">
                      Practical skills, mentorship, and peer community.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="font-bold tracking-wide text-[#14265B] uppercase">
                    Requirements
                  </p>
                  {detailCourse.requirements.length > 0 ? (
                    <ul className="space-y-1 text-[#475569]">
                      {detailCourse.requirements.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14265B]"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#64748B]">
                      Completed online application.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5E7EB] pt-4">
                {!detailIsSynthetic && (
                  <SecondaryButton size="sm" asChild>
                    <Link href={`/opportunities/${detailCourse.slug}`}>
                      Open Opportunity Page
                    </Link>
                  </SecondaryButton>
                )}
                {detailIsPlanned ? (
                  <PrimaryButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      const target = detailCourse;
                      setDetailCourse(null);
                      setNotifyOpp(target);
                    }}
                  >
                    Notify me when it opens
                  </PrimaryButton>
                ) : detailIsClosed ? (
                  <PrimaryButton type="button" size="sm" disabled>
                    Applications Closed
                  </PrimaryButton>
                ) : (
                  <PrimaryButton
                    type="button"
                    size="sm"
                    className="whitespace-nowrap"
                    onClick={() => {
                      const target = detailCourse;
                      setDetailCourse(null);
                      handleApplyClick(target);
                    }}
                  >
                    <span>Apply to Start Course</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </PrimaryButton>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <NotifyMeDialog
        opportunity={notifyOpp}
        open={Boolean(notifyOpp)}
        onOpenChange={(open) => !open && setNotifyOpp(null)}
      />

      <Dialog
        open={Boolean(applyPromptOpp)}
        onOpenChange={(open) => !open && setApplyPromptOpp(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Apply to {applyPromptOpp?.title}</DialogTitle>
            <DialogDescription>
              Course applications are submitted through an Applicant account. You
              are currently signed in as {user?.firstName} (
              {user?.role.replace(/_/g, " ")}).
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2.5 pt-2">
            <PrimaryButton
              type="button"
              onClick={() => handleSignOutAndAuth("register")}
            >
              Create New Account &amp; Apply
            </PrimaryButton>
            <SecondaryButton
              type="button"
              onClick={() => handleSignOutAndAuth("login")}
            >
              Sign In with Existing Applicant Account
            </SecondaryButton>
            <SecondaryButton
              type="button"
              onClick={handleSwitchToApplicantAndApply}
            >
              Use Applicant Account &amp; Apply
            </SecondaryButton>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
