"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Layers,
  MapPin,
  Share2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NotifyMeDialog } from "@/components/public/PublicCards";
import { brandConfig } from "@/lib/config/brand.config";
import { usePublicItemBySlug } from "@/lib/api/use-public-item";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function OpportunityDetailPage() {
  const params = useParams<{ slug: string }>();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { opportunities, programs, activities } = state.db;

  const [notifyOpen, setNotifyOpen] = React.useState(false);

  const hydrated = React.useSyncExternalStore(
    (onStoreChange) => {
      const unsub = useDemoStore.persist?.onFinishHydration?.(onStoreChange);
      return typeof unsub === "function" ? unsub : () => {};
    },
    () => useDemoStore.persist?.hasHydrated?.() ?? true,
    () => false
  );

  const decodedSlug = React.useMemo(() => {
    const raw = params?.slug ?? "";
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }, [params?.slug]);

  const fromStore = opportunities.find(
    (o) => o.slug === decodedSlug || o.id === decodedSlug
  );
  const { item: fetched, loading: fetching } = usePublicItemBySlug(
    "opportunities",
    fromStore ? undefined : decodedSlug
  );
  const opportunity = fromStore ?? fetched;

  if (!opportunity && (!hydrated || fetching)) {
    return (
      <main
        id="main-content"
        className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6"
      >
        <LoadingState variant="detail" />
      </main>
    );
  }

  if (!opportunity) {
    return (
      <main
        id="main-content"
        className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6"
      >
        <EmptyState
          title="Opportunity not found"
          description="This opportunity may have been removed or the link is incorrect."
          action={
            <SecondaryButton asChild>
              <Link href="/opportunities">Back to Opportunities</Link>
            </SecondaryButton>
          }
        />
      </main>
    );
  }

  const program = programs.find((p) => p.id === opportunity.programId);
  const activity = activities.find((a) => a.id === opportunity.activityId);
  const is2027 = opportunity.status === "coming_soon";
  const isClosed = opportunity.status === "closed";

  const applyHref =
    user?.role === "applicant"
      ? `/applicant/applications/new?opportunityId=${opportunity.id}`
      : `/login?next=/applicant/applications/new?opportunityId=${opportunity.id}`;

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Opportunity link copied to clipboard.");
    } catch {
      toast.info("Copy the URL from your browser address bar to share.");
    }
  };

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Opportunities", href: "/opportunities" },
              { label: opportunity.title },
            ]}
          />
          <SecondaryButton size="sm" asChild>
            <Link href="/opportunities">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>All Opportunities</span>
            </Link>
          </SecondaryButton>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Main content */}
          <div className="space-y-8 lg:col-span-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {opportunity.isDemo && <Badge variant="outline">Sample</Badge>}
                <StatusBadge status={opportunity.status} />
                <Badge variant="orange">{opportunity.category}</Badge>
                {activity && (
                  <Badge variant="info" className="gap-1">
                    <Layers className="h-3 w-3" aria-hidden="true" />
                    <span>{activity.name}</span>
                  </Badge>
                )}
              </div>
              <h1 className="font-serif text-3xl font-bold text-[#14265B] sm:text-4xl">
                {opportunity.title}
              </h1>
              {program && (
                <p className="text-sm font-bold text-[#D9702A]">
                  <Link
                    href={`/programs/${program.slug}`}
                    className="hover:underline"
                  >
                    {program.name}
                  </Link>
                </p>
              )}
              <p className="text-base text-[#1E293B]">{opportunity.summary}</p>
            </div>

            <CoverFlyerBanner
              src={opportunity.coverImage}
              alt={opportunity.title}
              size="hero"
            />

            <Card>
              <CardHeader>
                <CardTitle>About this Opportunity</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-[#1E293B]">
                <p className="whitespace-pre-line leading-relaxed">
                  {opportunity.description}
                </p>
              </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Eligibility</CardTitle>
                </CardHeader>
                <CardContent>
                  {opportunity.eligibility.length > 0 ? (
                    <ul className="space-y-2 text-sm text-[#1E293B]">
                      {opportunity.eligibility.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[#64748B]">
                      Open to young Africans aged {opportunity.ageMin}–
                      {opportunity.ageMax}.
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Benefits</CardTitle>
                </CardHeader>
                <CardContent>
                  {opportunity.benefits.length > 0 ? (
                    <ul className="space-y-2 text-sm text-[#1E293B]">
                      {opportunity.benefits.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[#64748B]">
                      Mentorship, practical skills training, and peer support.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Application Requirements
                </CardTitle>
              </CardHeader>
              <CardContent>
                {opportunity.requirements.length > 0 ? (
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#1E293B]">
                    {opportunity.requirements.map((req) => (
                      <li key={req}>{req}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#64748B]">
                    Completed online application form.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <Card className="border-t-4 border-t-[#EF863E] bg-[#F5F6FA]">
              <CardHeader>
                <CardTitle>Key Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-[#1E293B]">
                <p className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[#14265B]" />
                  <span>
                    {opportunity.location} (
                    <span className="capitalize">
                      {opportunity.mode.replace(/_/g, " ")}
                    </span>
                    )
                  </span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 shrink-0 text-[#14265B]" />
                  <span>
                    Ages {opportunity.ageMin}–{opportunity.ageMax}
                    {opportunity.genderFocus === "female"
                      ? " · Girls & young women"
                      : " · Young men & women"}
                  </span>
                </p>
                {!is2027 ? (
                  <>
                    <p className="flex items-center gap-2.5">
                      <Calendar className="h-4 w-4 shrink-0 text-[#14265B]" />
                      <span>
                        <strong>Opens:</strong> {formatDate(opportunity.opensAt)}
                      </span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Calendar className="h-4 w-4 shrink-0 text-[#D9702A]" />
                      <span>
                        <strong>Deadline:</strong>{" "}
                        {formatDate(opportunity.deadline)}
                      </span>
                    </p>
                    {opportunity.startDate && (
                      <p className="flex items-center gap-2.5">
                        <Calendar className="h-4 w-4 shrink-0 text-[#15803D]" />
                        <span>
                          <strong>Starts:</strong>{" "}
                          {formatDate(opportunity.startDate)}
                        </span>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="rounded-[8px] bg-[#FDEEE3] p-3 text-xs font-bold text-[#14265B]">
                    Planned for 2027. Applications are not open yet.
                  </p>
                )}

                <div className="space-y-2 pt-2">
                  {is2027 ? (
                    <PrimaryButton
                      className="w-full"
                      onClick={() => setNotifyOpen(true)}
                    >
                      Notify me when it opens (2027)
                    </PrimaryButton>
                  ) : isClosed ? (
                    <PrimaryButton className="w-full" disabled>
                      Applications Closed
                    </PrimaryButton>
                  ) : (
                    <PrimaryButton className="w-full" asChild>
                      <Link href={applyHref}>Apply Now</Link>
                    </PrimaryButton>
                  )}

                  <SecondaryButton
                    type="button"
                    className="w-full"
                    onClick={() => void handleCopyShare()}
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Share link</span>
                  </SecondaryButton>
                </div>

                <p className="border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
                  Questions? Contact{" "}
                  <a
                    href={`mailto:${brandConfig.email}`}
                    className="font-semibold text-[#14265B] underline"
                  >
                    {brandConfig.email}
                  </a>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <NotifyMeDialog
        opportunity={opportunity}
        open={notifyOpen}
        onOpenChange={setNotifyOpen}
      />
    </main>
  );
}
