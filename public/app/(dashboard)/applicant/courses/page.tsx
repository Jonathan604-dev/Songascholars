"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Eye,
  Globe,
  MapPin,
  Search,
  Send,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useStudentWorkspace,
  type StudentCatalogCourse,
} from "@/features/student/useStudentWorkspace";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDate } from "@/lib/utils/formatters";

function CatalogSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-14 w-full rounded-[10px]" />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="overflow-hidden">
            <Skeleton className="h-44 w-full rounded-none" />
            <CardContent className="space-y-2 pt-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-12 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function ApplicantCoursesPage() {
  const { user, data, loading, reload } = useStudentWorkspace();

  const [search, setSearch] = React.useState("");
  const [programFilter, setProgramFilter] = React.useState("all");
  const [modeFilter, setModeFilter] = React.useState("all");

  const [detailsCourse, setDetailsCourse] =
    React.useState<StudentCatalogCourse | null>(null);
  const [applyCourse, setApplyCourse] =
    React.useState<StudentCatalogCourse | null>(null);

  // Quick Apply form fields
  const [educationLevel, setEducationLevel] = React.useState<
    "Secondary" | "TVET" | "University" | "Graduate" | "Not in school"
  >("University");
  const [institution, setInstitution] = React.useState(
    user?.schoolOrInstitution ?? ""
  );
  const [whyOpportunity, setWhyOpportunity] = React.useState("");
  const [whatToGain, setWhatToGain] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const appByOppId = React.useMemo(() => {
    const map = new Map<string, { id: string; status: string }>();
    for (const a of data?.applications ?? []) {
      map.set(a.opportunityId, { id: a.id, status: a.status });
    }
    return map;
  }, [data?.applications]);

  const enrolledProgramIds = React.useMemo(
    () =>
      new Map(
        (data?.enrolledCourses ?? []).map((c) => [c.programId, c.cohortId])
      ),
    [data?.enrolledCourses]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.catalogCourses ?? [])
      .filter((c) =>
        programFilter === "all" ? true : c.programSlug === programFilter
      )
      .filter((c) => (modeFilter === "all" ? true : c.mode === modeFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          c.programName.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      });
  }, [data?.catalogCourses, programFilter, modeFilter, search]);

  const openApplyModal = (course: StudentCatalogCourse) => {
    setDetailsCourse(null);
    setApplyCourse(course);
    setInstitution(user?.schoolOrInstitution ?? "");
    setWhyOpportunity("");
    setWhatToGain("");
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyCourse || !user) return;
    if (whyOpportunity.trim().length < 15) {
      toast.error(
        "Please share a brief motivation (at least 15 characters) explaining why you want to join."
      );
      return;
    }

    setSubmitting(true);
    try {
      const draft = (await liveApplicationsApi.createDraft(applyCourse.id)) as {
        id: string;
      };
      if (!draft?.id) {
        throw new Error("Could not initialize application.");
      }

      await liveApplicationsApi.updateDraft(draft.id, {
        currentStep: 6,
        personalInfo: {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          ...(user.phone && user.phone.length >= 7 ? { phone: user.phone } : {}),
          ...(user.country ? { country: user.country } : {}),
        },
        educationInfo: {
          currentLevel: educationLevel,
          ...(institution.trim() ? { institution: institution.trim() } : {}),
        },
        motivation: {
          whyOpportunity: whyOpportunity.trim(),
          ...(whatToGain.trim() ? { whatToGain: whatToGain.trim() } : {}),
        },
        declarationAccepted: true,
      });

      await liveApplicationsApi.submit(draft.id);
      await invalidateEntityCache("applications");
      await invalidateEntityCache("learning");
      await reload(true);

      toast.success(
        `Application submitted for "${applyCourse.title}"! You will be notified once reviewed.`
      );
      setApplyCourse(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit application."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Browse Courses">
        {loading && !data ? (
          <CatalogSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-white p-4">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search courses or programs..."
                  className="pl-9"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={programFilter} onValueChange={setProgramFilter}>
                  <SelectTrigger className="w-[210px]">
                    <SelectValue placeholder="All Programs" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Programs</SelectItem>
                    <SelectItem value="leadership-academy">
                      Songa Leadership Academy
                    </SelectItem>
                    <SelectItem value="girls-initiative">
                      Songa Girls Initiative
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select value={modeFilter} onValueChange={setModeFilter}>
                  <SelectTrigger className="w-[155px]">
                    <SelectValue placeholder="All Modes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Modes</SelectItem>
                    <SelectItem value="in_person">In person</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Course Cards */}
            {filtered.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <BookOpen className="mb-3 h-8 w-8 text-[#94A3B8]" />
                  <h3 className="font-serif text-lg font-bold text-[#14265B]">
                    No courses match your filters
                  </h3>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Try clearing your search or switching program filter.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((course) => {
                  const existingApp = appByOppId.get(course.id);
                  const enrolledCohortId = enrolledProgramIds.get(course.programId);
                  const isClosed =
                    course.status === "closed" || course.status === "coming_soon";

                  return (
                    <Card
                      key={course.id}
                      className="flex flex-col overflow-hidden border-[#E5E7EB]"
                    >
                      <CoverFlyerBanner
                        src={course.coverImage || DEFAULT_COVER_FLYER}
                        alt={course.title}
                        size="card"
                        className="h-44 rounded-none"
                      />
                      <CardContent className="flex-1 space-y-2.5 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="orange">
                            {course.programShortName}
                          </Badge>
                          <StatusBadge status={course.status} />
                        </div>
                        <h3 className="font-serif text-lg font-bold text-[#14265B]">
                          {course.title}
                        </h3>
                        <p className="line-clamp-3 text-sm text-[#475569]">
                          {course.summary}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[#64748B]">
                          <span className="inline-flex items-center gap-1">
                            {course.mode === "online" ? (
                              <Globe className="h-3.5 w-3.5" />
                            ) : (
                              <MapPin className="h-3.5 w-3.5" />
                            )}
                            {course.location}
                          </span>
                          {course.deadline && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              Deadline: {formatDate(course.deadline)}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            Ages {course.ageMin}–{course.ageMax}
                          </span>
                        </div>
                      </CardContent>
                      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={() => setDetailsCourse(course)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Details</span>
                        </SecondaryButton>

                        {existingApp?.status === "enrolled" && enrolledCohortId ? (
                          <PrimaryButton size="sm" asChild>
                            <Link
                              href={`/applicant/my-courses/${enrolledCohortId}`}
                            >
                              <span>Open Classroom</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </PrimaryButton>
                        ) : existingApp ? (
                          <Badge variant="default" className="py-1.5 px-2.5">
                            Applied ({existingApp.status.replace(/_/g, " ")})
                          </Badge>
                        ) : (
                          <PrimaryButton
                            type="button"
                            size="sm"
                            disabled={isClosed}
                            onClick={() => openApplyModal(course)}
                          >
                            <span>
                              {isClosed ? "Intake Closed" : "Apply to Start"}
                            </span>
                          </PrimaryButton>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Course Details Modal */}
        <Dialog
          open={Boolean(detailsCourse)}
          onOpenChange={(open) => !open && setDetailsCourse(null)}
        >
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
            {detailsCourse && (
              <>
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-2 pb-1">
                    <Badge variant="orange">
                      {detailsCourse.programName}
                    </Badge>
                    <StatusBadge status={detailsCourse.status} />
                  </div>
                  <DialogTitle className="font-serif text-xl text-[#14265B]">
                    {detailsCourse.title}
                  </DialogTitle>
                  <DialogDescription>
                    {detailsCourse.location} ·{" "}
                    {detailsCourse.mode.replace(/_/g, " ")} · Ages{" "}
                    {detailsCourse.ageMin}–{detailsCourse.ageMax}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <CoverFlyerBanner
                    src={detailsCourse.coverImage || DEFAULT_COVER_FLYER}
                    alt={detailsCourse.title}
                    size="card"
                    className="h-48"
                  />
                  <p className="whitespace-pre-line text-sm text-[#1E293B]">
                    {detailsCourse.description}
                  </p>
                  {detailsCourse.benefits.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B]">
                        What You Will Gain
                      </h4>
                      <ul className="space-y-1 text-sm text-[#475569]">
                        {detailsCourse.benefits.map((b, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {detailsCourse.eligibility.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B]">
                        Eligibility
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-[#475569]">
                        {detailsCourse.eligibility.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {detailsCourse.requirements.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B]">
                        Requirements
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-[#475569]">
                        {detailsCourse.requirements.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <SecondaryButton
                      type="button"
                      size="sm"
                      onClick={() => setDetailsCourse(null)}
                    >
                      Close
                    </SecondaryButton>
                    {!appByOppId.has(detailsCourse.id) &&
                      detailsCourse.status !== "closed" &&
                      detailsCourse.status !== "coming_soon" && (
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() => openApplyModal(detailsCourse)}
                        >
                          Apply to Start
                        </PrimaryButton>
                      )}
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Apply to Start Modal */}
        <Dialog
          open={Boolean(applyCourse)}
          onOpenChange={(open) => !open && setApplyCourse(null)}
        >
          <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Apply to {applyCourse?.title}</DialogTitle>
              <DialogDescription>
                {applyCourse?.programName} — your application is submitted directly
                to the program coordinator for review.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleApplySubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="ap-edu" label="Education Level" required>
                  <Select
                    value={educationLevel}
                    onValueChange={(v) =>
                      setEducationLevel(
                        v as
                          | "Secondary"
                          | "TVET"
                          | "University"
                          | "Graduate"
                          | "Not in school"
                      )
                    }
                  >
                    <SelectTrigger id="ap-edu">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Secondary">Secondary</SelectItem>
                      <SelectItem value="TVET">TVET</SelectItem>
                      <SelectItem value="University">University</SelectItem>
                      <SelectItem value="Graduate">Graduate</SelectItem>
                      <SelectItem value="Not in school">Not in school</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="ap-inst" label="School / Institution">
                  <Input
                    id="ap-inst"
                    placeholder="e.g. University of Rwanda"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                  />
                </FormField>
              </div>

              <FormField
                id="ap-why"
                label="Why do you want to join this course?"
                required
              >
                <Textarea
                  id="ap-why"
                  rows={4}
                  placeholder="Share your goals, interest, and what drives you to take this course..."
                  value={whyOpportunity}
                  onChange={(e) => setWhyOpportunity(e.target.value)}
                />
              </FormField>

              <FormField
                id="ap-gain"
                label="What do you hope to gain or build?"
              >
                <Textarea
                  id="ap-gain"
                  rows={3}
                  placeholder="Skills, projects, or community impact you plan to achieve..."
                  value={whatToGain}
                  onChange={(e) => setWhatToGain(e.target.value)}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setApplyCourse(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={submitting}>
                  <Send className="h-4 w-4" />
                  <span>Submit Application</span>
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
