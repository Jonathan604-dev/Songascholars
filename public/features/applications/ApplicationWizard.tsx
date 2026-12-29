"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Printer, Save } from "lucide-react";
import { toast } from "sonner";
import { MultiStepWizard } from "@/components/forms/MultiStepWizard";
import { FormField } from "@/components/forms/FormField";
import { FileUpload } from "@/components/forms/FileUpload";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { liveApplicationsApi, livePublicApi } from "@/lib/api/live-services";
import { siteConfig } from "@/lib/config/site.config";
import { applicationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import {
  buildLiveApplicationPatch,
  extractItems,
  mapLiveApplication,
  normalizeOpportunity,
  normalizePublicProgram,
} from "./live-application-adapter";
import { ALL_COUNTRIES } from "@/lib/utils/countries";
import { calculateAge, countWords, formatDate } from "@/lib/utils/formatters";
import type {
  Application,
  ApplicationEducationInfo,
  ApplicationExperienceInfo,
  ApplicationPersonalInfo,
  Cohort,
  Opportunity,
  Program,
  UploadedDocument,
} from "@/types";

const STEPS = [
  { id: "personal", title: "Personal" },
  { id: "education", title: "Education" },
  { id: "program", title: "Program" },
  { id: "motivation", title: "Motivation" },
  { id: "experience", title: "Experience" },
  { id: "documents", title: "Documents" },
  { id: "review", title: "Review" },
];

const SKILL_OPTIONS = [
  "Communication",
  "Teamwork",
  "Leadership",
  "Public Speaking",
  "Problem Solving",
  "Community Service",
  "Digital Literacy",
  "HTML / CSS / JS",
];

const IS_LIVE = !siteConfig.demoMode;

interface WizardSources {
  opportunities: Opportunity[];
  programs: Program[];
  cohorts: Cohort[];
  existingDraft?: Application;
  /** The parent or guardian this learner already gave at sign-up. */
  guardian?: Application["personal"]["guardian"];
}

interface WizardProps {
  initialOpportunityId?: string;
  initialProgramId?: string;
  draftId?: string;
}

/** The application this learner already started for the course, also when the link does not name it. */
async function loadStartedApplication(userId: string, draftId?: string, opportunityId?: string) {
  let id = draftId;
  if (!id && opportunityId) {
    const mine = extractItems(await liveApplicationsApi.listMine(userId));
    id = mine
      .filter(
        (a) =>
          a.opportunity_id === opportunityId &&
          !["withdrawn", "rejected"].includes(String(a.status))
      )
      .map((a) => String(a.id))[0];
  }
  return id ? liveApplicationsApi.getById(id, userId) : null;
}

const WAY_TO_LEARN = {
  in_person: "In person",
  online: "Online",
  hybrid: "In person and online",
} as const;

/**
 * Loads the data the wizard needs (live backend, or the demo store in demo mode)
 * before mounting the form, because the form seeds its state from it on first render.
 */
export function ApplicationWizard(props: WizardProps) {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const [live, setLive] = React.useState<WizardSources | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!IS_LIVE || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const [oppRes, progRes, draftRow, guardianRes] = await Promise.all([
          livePublicApi.getAllOpportunities(),
          livePublicApi.getPrograms(),
          loadStartedApplication(user.id, props.draftId, props.initialOpportunityId),
          liveApplicationsApi.getMyGuardian(user.id).catch(() => ({ guardian: null })),
        ]);
        if (cancelled) return;
        setLive({
          opportunities: extractItems(oppRes).map(normalizeOpportunity),
          programs: extractItems(progRes).map(normalizePublicProgram),
          cohorts: [],
          existingDraft: draftRow ? mapLiveApplication(draftRow) : undefined,
          guardian: guardianRes.guardian ?? undefined,
        });
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Could not load the application form."
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.draftId, props.initialOpportunityId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!IS_LIVE) {
    return (
      <ApplicationWizardForm
        {...props}
        sources={{
          opportunities: state.db.opportunities,
          programs: state.db.programs,
          cohorts: state.db.cohorts,
          existingDraft: state.db.applications.find((a) => a.id === props.draftId),
        }}
      />
    );
  }

  if (loadError) {
    return (
      <Card className="mx-auto max-w-3xl">
        <CardContent className="space-y-3 p-6 text-sm text-[#1E293B]">
          <p className="font-bold text-[#B91C1C]">{loadError}</p>
          <SecondaryButton asChild>
            <Link href="/applicant/applications">Back to My Applications</Link>
          </SecondaryButton>
        </CardContent>
      </Card>
    );
  }

  if (!live) {
    return (
      <p className="py-12 text-center text-sm text-[#64748B]">
        Loading application form…
      </p>
    );
  }

  if (live.existingDraft && !["draft", "information_required"].includes(live.existingDraft.status)) {
    return (
      <Card className="mx-auto max-w-3xl">
        <CardContent className="space-y-3 p-6 text-sm text-[#1E293B]">
          <p>
            Application <strong>{live.existingDraft.reference}</strong> has already been
            submitted and can no longer be edited.
          </p>
          <SecondaryButton asChild>
            <Link href={`/applicant/applications/${live.existingDraft.id}`}>
              View application
            </Link>
          </SecondaryButton>
        </CardContent>
      </Card>
    );
  }

  return <ApplicationWizardForm {...props} sources={live} />;
}

function ApplicationWizardForm({
  initialOpportunityId,
  initialProgramId,
  sources,
}: WizardProps & { sources: WizardSources }) {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { opportunities, programs, cohorts, existingDraft } = sources;

  const openOpportunities = React.useMemo(
    () =>
      opportunities.filter(
        (o) =>
          o.status === "open" ||
          o.status === "closing_soon" ||
          // Keep the draft's own opportunity selectable even if it has since closed
          o.id === existingDraft?.opportunityId
      ),
    [opportunities, existingDraft?.opportunityId]
  );

  const defaultOpp =
    openOpportunities.find((o) => o.id === existingDraft?.opportunityId) ??
    openOpportunities.find((o) => o.id === initialOpportunityId) ??
    openOpportunities.find((o) => o.programId === initialProgramId) ??
    openOpportunities[0];

  const [activeDraftId, setActiveDraftId] = React.useState<string | undefined>(
    existingDraft?.id
  );
  const [step, setStep] = React.useState<number>(
    existingDraft ? Math.max(0, Math.min(6, existingDraft.currentStep - 1)) : 0
  );

  const [personal, setPersonal] = React.useState<ApplicationPersonalInfo>(() => ({
    firstName: existingDraft?.personal.firstName ?? user?.firstName ?? "",
    lastName: existingDraft?.personal.lastName ?? user?.lastName ?? "",
    email: existingDraft?.personal.email ?? user?.email ?? "",
    phone: existingDraft?.personal.phone ?? user?.phone ?? "+250788000000",
    country: existingDraft?.personal.country ?? user?.country ?? "Rwanda",
    city: existingDraft?.personal.city ?? "",
    dateOfBirth: existingDraft?.personal.dateOfBirth ?? user?.dateOfBirth ?? "",
    gender: existingDraft?.personal.gender ?? "Prefer not to say",
    guardian: existingDraft?.personal.guardian?.guardianName
      ? existingDraft.personal.guardian
      : (sources.guardian ?? user?.guardian),
  }));

  const [education, setEducation] = React.useState<ApplicationEducationInfo>(() => ({
    currentLevel:
      existingDraft?.education.currentLevel ??
      ((user?.educationLevel as ApplicationEducationInfo["currentLevel"]) ||
        "Secondary"),
    institution:
      existingDraft?.education.institution ?? user?.schoolOrInstitution ?? "",
    yearOrLevel: existingDraft?.education.yearOrLevel ?? "",
    fieldOfStudy: existingDraft?.education.fieldOfStudy ?? "",
    highestQualification: existingDraft?.education.highestQualification ?? "",
  }));

  const [opportunityId, setOpportunityId] = React.useState<string>(
    existingDraft?.opportunityId ?? defaultOpp?.id ?? ""
  );

  const selectedOpp =
    opportunities.find((o) => o.id === opportunityId) ?? defaultOpp;
  const selectedProgram = programs.find((p) => p.id === selectedOpp?.programId);
  const isTechSisters = selectedOpp?.activityId === "act_tech_sisters";

  const [experience, setExperience] = React.useState<ApplicationExperienceInfo>(
    () => ({
      leadershipRoles: existingDraft?.experience.leadershipRoles ?? "",
      volunteering: existingDraft?.experience.volunteering ?? "",
      skills: existingDraft?.experience.skills ?? [],
      codingExperience: existingDraft?.experience.codingExperience ?? "none",
      hasDeviceAccess: existingDraft?.experience.hasDeviceAccess ?? true,
      hasInternetAccess: existingDraft?.experience.hasInternetAccess ?? true,
      preferredCohortId: existingDraft?.experience.preferredCohortId ?? "",
      preferredMode:
        existingDraft?.experience.preferredMode ??
        selectedOpp?.mode ??
        "in_person",
      heardFrom: existingDraft?.experience.heardFrom ?? "Website",
    })
  );

  const [motivation, setMotivation] = React.useState(() => ({
    whyOpportunity: existingDraft?.motivation.whyOpportunity ?? "",
    whatToGain: existingDraft?.motivation.whatToGain ?? "",
    howToServe: existingDraft?.motivation.howToServe ?? "",
  }));

  const [documents, setDocuments] = React.useState<UploadedDocument[]>(
    existingDraft?.documents ?? []
  );
  const [chosenDocCategory, setDocCategory] =
    React.useState<UploadedDocument["category"] | null>(null);

  const [declaration, setDeclaration] = React.useState(
    Boolean(existingDraft?.declarationAccepted)
  );
  const [stepErrors, setStepErrors] = React.useState<string[]>([]);
  const [lastSavedLabel, setLastSavedLabel] = React.useState<string | null>(
    null
  );
  const [confirmSubmitOpen, setConfirmSubmitOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedApp, setSubmittedApp] = React.useState<{
    id: string;
    reference: string;
  } | null>(null);

  const age = calculateAge(personal.dateOfBirth);
  const isMinor = age !== null && age >= 15 && age <= 17;
  // Under 18, the parent's paper is the required one, so it is offered first.
  const needsGuardianPaper =
    isMinor && !documents.some((d) => d.category === "Guardian Consent");
  const docCategory: UploadedDocument["category"] =
    chosenDocCategory ?? (needsGuardianPaper ? "Guardian Consent" : "ID / Passport");

  // Live mode: a single in-flight create so autosave + step change can't create two drafts.
  const createDraftPromiseRef = React.useRef<Promise<string> | null>(null);
  const lastSavedPayloadRef = React.useRef<string | null>(null);
  const lastErrorRef = React.useRef<string | null>(null);

  const ensureLiveDraftId = React.useCallback(
    async (oppId: string): Promise<string> => {
      if (activeDraftId) return activeDraftId;
      if (!createDraftPromiseRef.current) {
        createDraftPromiseRef.current = liveApplicationsApi
          .createDraft(oppId)
          .then((created) => {
            setActiveDraftId(created.id);
            return created.id;
          })
          .finally(() => {
            createDraftPromiseRef.current = null;
          });
      }
      return createDraftPromiseRef.current;
    },
    [activeDraftId]
  );

  const saveLiveDraft = React.useCallback(
    async (currentStep: number, declarationAccepted: boolean, force: boolean) => {
      if (!selectedOpp) throw new Error("Select an opportunity first.");
      const patch = buildLiveApplicationPatch({
        currentStep,
        personal,
        education,
        motivation,
        experience,
        documents,
        declarationAccepted,
      });
      const serialized = JSON.stringify([selectedOpp.id, patch]);
      if (!force && activeDraftId && serialized === lastSavedPayloadRef.current) {
        return { id: activeDraftId, changed: false };
      }
      const id = await ensureLiveDraftId(selectedOpp.id);
      await liveApplicationsApi.updateDraft(id, patch);
      lastSavedPayloadRef.current = serialized;
      return { id, changed: true };
    },
    [
      selectedOpp,
      personal,
      education,
      motivation,
      experience,
      documents,
      activeDraftId,
      ensureLiveDraftId,
    ]
  );

  const persistDraftNow = React.useCallback(
    async (silent = false) => {
      if (!user || !selectedOpp || submittedApp) return;
      const payload = {
        applicantId: user.id,
        opportunityId: selectedOpp.id,
        programId: selectedOpp.programId,
        currentStep: step + 1,
        personal,
        education,
        motivation,
        experience,
        documents,
        declarationAccepted: declaration,
      };
      // Live: don't create a server draft in the background before the applicant has
      // confirmed the opportunity (step 3) — the backend can't change it afterwards.
      if (IS_LIVE && silent && !activeDraftId && step < 3) return;
      try {
        if (IS_LIVE) {
          const { changed } = await saveLiveDraft(step + 1, declaration, !silent);
          lastErrorRef.current = null;
          if (!changed) return;
        } else if (activeDraftId) {
          await applicationsService.updateDraft(activeDraftId, payload);
        } else {
          const created = await applicationsService.createDraft(payload);
          setActiveDraftId(created.id);
        }
        setLastSavedLabel(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
        if (!silent) {
          toast.success(
            IS_LIVE ? "Application draft saved." : "Application draft saved here."
          );
        }
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Could not save draft right now.";
        // Silent autosave: surface each distinct server error once (e.g. age or duplicate rules)
        if (!silent || (IS_LIVE && lastErrorRef.current !== message)) {
          toast.error(message);
        }
        lastErrorRef.current = message;
      }
    },
    [
      user,
      selectedOpp,
      submittedApp,
      step,
      personal,
      education,
      motivation,
      experience,
      documents,
      declaration,
      activeDraftId,
      saveLiveDraft,
    ]
  );

  // Autosave draft every 10 seconds
  React.useEffect(() => {
    const timer = setInterval(() => {
      void persistDraftNow(true);
    }, 10_000);
    return () => clearInterval(timer);
  }, [persistDraftNow]);

  const validateStep = (idx: number): boolean => {
    const errs: string[] = [];
    if (idx === 0) {
      if (!personal.firstName.trim() || !personal.lastName.trim()) {
        errs.push("First and last name are required.");
      }
      if (!personal.email.includes("@")) errs.push("Valid email is required.");
      if (!personal.phone.trim()) errs.push("Phone number is required.");
      if (!personal.city.trim()) errs.push("City/district is required.");
      if (!personal.dateOfBirth) {
        errs.push("Date of birth is required.");
      } else if (age !== null && age < 15) {
        errs.push("Applicants must be at least 15 years old.");
      }
      if (isMinor) {
        if (
          !personal.guardian?.guardianName ||
          !personal.guardian?.relationship ||
          !personal.guardian?.guardianPhone ||
          !personal.guardian?.consentGiven
        ) {
          errs.push(
            "Guardian details and consent checkbox are required for ages 15–17."
          );
        }
      }
    } else if (idx === 1) {
      if (!education.institution.trim()) {
        errs.push("School or institution name is required.");
      }
      if (!education.yearOrLevel.trim()) {
        errs.push("Current year or level is required.");
      }
      if (!education.highestQualification.trim()) {
        errs.push("Highest qualification is required.");
      }
    } else if (idx === 2) {
      if (!selectedOpp) errs.push("Select an open opportunity.");
    } else if (idx === 3) {
      const checks = [
        { label: "Why this opportunity", text: motivation.whyOpportunity },
        { label: "What you hope to gain", text: motivation.whatToGain },
        { label: "How you will serve others", text: motivation.howToServe },
      ];
      checks.forEach((c) => {
        const w = countWords(c.text);
        if (w < 150 || w > 500) {
          errs.push(
            `"${c.label}" must be 150–500 words (currently ${w} words).`
          );
        }
      });
    } else if (idx === 5) {
      if (documents.length === 0) {
        errs.push("Attach at least one supporting document.");
      }
      if (
        isMinor &&
        !documents.some((d) => d.category === "Guardian Consent")
      ) {
        errs.push(
          "Because you are under 18, attach your parent or guardian's consent. Choose “Guardian Consent” as the document type, then upload the file."
        );
      }
    }

    setStepErrors(errs);
    return errs.length === 0;
  };

  const handleStepChange = (nextStep: number) => {
    setStepErrors([]);
    setStep(nextStep);
    void persistDraftNow(true);
  };

  const handleSubmitConfirmed = async () => {
    if (!declaration) {
      setStepErrors([
        "You must check the declaration box before submitting.",
      ]);
      return;
    }
    if (!user || !selectedOpp) return;

    setSubmitting(true);
    if (IS_LIVE) {
      try {
        const { id } = await saveLiveDraft(6, true, true);
        const submitted = await liveApplicationsApi.submit(id);
        setSubmittedApp({ id: submitted.id, reference: submitted.reference });
        toast.success(`Application ${submitted.reference} submitted.`);
      } catch (err) {
        toast.error(
          err instanceof Error && err.message
            ? err.message
            : "Could not submit your application. Please try again."
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }
    try {
      let targetId = activeDraftId;
      const payload = {
        applicantId: user.id,
        opportunityId: selectedOpp.id,
        programId: selectedOpp.programId,
        currentStep: 7,
        personal,
        education,
        motivation,
        experience,
        documents,
        declarationAccepted: true,
      };
      if (targetId) {
        await applicationsService.updateDraft(targetId, payload);
      } else {
        const created = await applicationsService.createDraft(payload);
        targetId = created.id;
        setActiveDraftId(created.id);
      }
      const submitted = await applicationsService.submit(targetId);
      setSubmittedApp({ id: submitted.id, reference: submitted.reference });
      toast.success(
        `Application ${submitted.reference} submitted.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not submit application."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedApp) {
    return (
      <Card className="mx-auto max-w-3xl border-t-4 border-t-[#15803D]">
        <CardHeader className="space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <p className="text-xs font-bold tracking-wider text-[#15803D] uppercase">
            {IS_LIVE ? "Application Submitted" : "Application Saved here"}
          </p>
          <CardTitle className="text-2xl">
            Reference: {submittedApp.reference}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 text-sm text-[#1E293B]">
          {IS_LIVE ? (
            <div className="rounded-[10px] border border-[#15803D] bg-[#DCFCE7] p-4 text-xs font-medium text-[#14265B]">
              Your application has been sent to the program coordinators for
              review. You can follow its status under My Applications.
            </div>
          ) : (
            <div className="rounded-[10px] border border-[#EF863E] bg-[#FDEEE3] p-4 text-xs font-medium text-[#14265B]">
              <strong>Honest </strong> Your application was saved in
              your browser&apos;s store. No email was sent to a coordinator.
            </div>
          )}

          <div className="space-y-3">
            <h3 className="font-serif text-lg font-bold text-[#14265B]">
              What happens next
            </h3>
            <ol className="space-y-2 border-l-2 border-[#EF863E] pl-4 text-xs">
              <li>
                <strong className="text-[#14265B]">1. Sent:</strong> The Songa
                team has your application.
              </li>
              <li>
                <strong className="text-[#14265B]">2. We read it:</strong> We may
                ask you for more information. If we do, you will get a message.
              </li>
              <li>
                <strong className="text-[#14265B]">3. Our answer:</strong> If you
                are accepted, you join a class and your lessons open here.
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap gap-3">
            <PrimaryButton asChild>
              <Link href={`/applicant/applications/${submittedApp.id}`}>
                View My Application
              </Link>
            </PrimaryButton>
            <SecondaryButton asChild>
              <Link href="/applicant">Back to Dashboard</Link>
            </SecondaryButton>
          </div>
        </CardContent>
      </Card>
    );
  }

  const wordStatus = (text: string) => {
    const w = countWords(text);
    const valid = w >= 150 && w <= 500;
    return (
      <span
        className={`text-xs font-bold tabular-nums ${
          valid ? "text-[#15803D]" : "text-[#B45309]"
        }`}
      >
        {w} / 150–500 words {valid ? "(OK)" : ""}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs text-[#64748B]">
        <span>
          Your answers save by themselves.
          {lastSavedLabel ? ` · Last saved at ${lastSavedLabel}` : ""}
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void persistDraftNow(false)}
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save now</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print preview</span>
          </Button>
        </div>
      </div>

      {stepErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-[10px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-4 text-xs text-[#B91C1C]"
        >
          <p className="font-bold">Please review the following before continuing:</p>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {stepErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <MultiStepWizard
        steps={STEPS}
        currentStep={step}
        onStepChange={handleStepChange}
        onValidateStep={validateStep}
        onSaveDraft={() => void persistDraftNow(false)}
        onSubmit={() => {
          if (!declaration) {
            setStepErrors([
              "Please tick the declaration checkbox before submitting.",
            ]);
            return;
          }
          setConfirmSubmitOpen(true);
        }}
        submitting={submitting}
        submitLabel="Submit Application"
      >
        {/* Step 1: Personal */}
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              1. Personal Information
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="wiz-first" label="First name" required>
                <Input
                  id="wiz-first"
                  value={personal.firstName}
                  onChange={(e) =>
                    setPersonal({ ...personal, firstName: e.target.value })
                  }
                />
              </FormField>
              <FormField id="wiz-last" label="Last name" required>
                <Input
                  id="wiz-last"
                  value={personal.lastName}
                  onChange={(e) =>
                    setPersonal({ ...personal, lastName: e.target.value })
                  }
                />
              </FormField>
              <FormField id="wiz-email" label="Email" required>
                <Input
                  id="wiz-email"
                  type="email"
                  value={personal.email}
                  onChange={(e) =>
                    setPersonal({ ...personal, email: e.target.value })
                  }
                />
              </FormField>
              <FormField id="wiz-phone" label="Phone" required>
                <Input
                  id="wiz-phone"
                  value={personal.phone}
                  onChange={(e) =>
                    setPersonal({ ...personal, phone: e.target.value })
                  }
                />
              </FormField>
              <FormField id="wiz-country" label="Country" required>
                <Select
                  value={personal.country}
                  onValueChange={(v) => setPersonal({ ...personal, country: v })}
                >
                  <SelectTrigger id="wiz-country">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ALL_COUNTRIES.map((c) => (
                      <SelectItem key={c.iso2} value={c.name}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="wiz-city" label="City / District" required>
                <Input
                  id="wiz-city"
                  value={personal.city}
                  onChange={(e) =>
                    setPersonal({ ...personal, city: e.target.value })
                  }
                />
              </FormField>
              <FormField id="wiz-dob" label="Date of birth" required>
                <Input
                  id="wiz-dob"
                  type="date"
                  value={personal.dateOfBirth}
                  onChange={(e) =>
                    setPersonal({ ...personal, dateOfBirth: e.target.value })
                  }
                />
              </FormField>
              <FormField id="wiz-gender" label="Gender">
                <Select
                  value={personal.gender ?? "Prefer not to say"}
                  onValueChange={(v) => setPersonal({ ...personal, gender: v })}
                >
                  <SelectTrigger id="wiz-gender">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Prefer not to say">
                      Prefer not to say
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            {isMinor && (
              <div className="space-y-3 rounded-[12px] border-2 border-[#EF863E] bg-[#FDEEE3]/60 p-4">
                <p className="text-xs font-bold text-[#D9702A] uppercase">
                  Safeguarding · Parent or Guardian Details (Age {age})
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="wg-name" label="Guardian full name" required>
                    <Input
                      id="wg-name"
                      value={personal.guardian?.guardianName ?? ""}
                      onChange={(e) =>
                        setPersonal({
                          ...personal,
                          guardian: {
                            guardianName: e.target.value,
                            relationship: personal.guardian?.relationship ?? "",
                            guardianPhone: personal.guardian?.guardianPhone ?? "",
                            consentGiven: Boolean(personal.guardian?.consentGiven),
                          },
                        })
                      }
                    />
                  </FormField>
                  <FormField id="wg-rel" label="Relationship" required>
                    <Input
                      id="wg-rel"
                      value={personal.guardian?.relationship ?? ""}
                      onChange={(e) =>
                        setPersonal({
                          ...personal,
                          guardian: {
                            guardianName: personal.guardian?.guardianName ?? "",
                            relationship: e.target.value,
                            guardianPhone: personal.guardian?.guardianPhone ?? "",
                            consentGiven: Boolean(personal.guardian?.consentGiven),
                          },
                        })
                      }
                    />
                  </FormField>
                  <FormField id="wg-phone" label="Guardian phone" required>
                    <Input
                      id="wg-phone"
                      value={personal.guardian?.guardianPhone ?? ""}
                      onChange={(e) =>
                        setPersonal({
                          ...personal,
                          guardian: {
                            guardianName: personal.guardian?.guardianName ?? "",
                            relationship: personal.guardian?.relationship ?? "",
                            guardianPhone: e.target.value,
                            consentGiven: Boolean(personal.guardian?.consentGiven),
                          },
                        })
                      }
                    />
                  </FormField>
                </div>
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="wg-consent"
                    checked={Boolean(personal.guardian?.consentGiven)}
                    onCheckedChange={(v) =>
                      setPersonal({
                        ...personal,
                        guardian: {
                          guardianName: personal.guardian?.guardianName ?? "",
                          relationship: personal.guardian?.relationship ?? "",
                          guardianPhone: personal.guardian?.guardianPhone ?? "",
                          consentGiven: Boolean(v),
                          consentDate: v ? new Date().toISOString() : undefined,
                        },
                      })
                    }
                  />
                  <label htmlFor="wg-consent" className="text-xs font-bold text-[#14265B]">
                    I confirm that my parent or guardian has consented to this application.
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Education */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              2. Education Background
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="edu-level" label="Current level" required>
                <Select
                  value={education.currentLevel}
                  onValueChange={(v) =>
                    setEducation({
                      ...education,
                      currentLevel: v as ApplicationEducationInfo["currentLevel"],
                    })
                  }
                >
                  <SelectTrigger id="edu-level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["Secondary", "TVET", "University", "Graduate", "Not in school"].map(
                      (lvl) => (
                        <SelectItem key={lvl} value={lvl}>
                          {lvl}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="edu-inst" label="School or institution" required>
                <Input
                  id="edu-inst"
                  value={education.institution}
                  onChange={(e) =>
                    setEducation({ ...education, institution: e.target.value })
                  }
                  placeholder="e.g. University of Rwanda / Lycee de Kigali"
                />
              </FormField>
              <FormField id="edu-year" label="Year or level" required>
                <Input
                  id="edu-year"
                  value={education.yearOrLevel}
                  onChange={(e) =>
                    setEducation({ ...education, yearOrLevel: e.target.value })
                  }
                  placeholder="e.g. S5, Year 2, Graduate"
                />
              </FormField>
              <FormField id="edu-field" label="Subjects or field of study">
                <Input
                  id="edu-field"
                  value={education.fieldOfStudy}
                  onChange={(e) =>
                    setEducation({ ...education, fieldOfStudy: e.target.value })
                  }
                  placeholder="e.g. Computer Science, PCB, Business"
                />
              </FormField>
              <FormField
                id="edu-qual"
                label="Highest qualification"
                required
                className="sm:col-span-2"
              >
                <Input
                  id="edu-qual"
                  value={education.highestQualification}
                  onChange={(e) =>
                    setEducation({
                      ...education,
                      highestQualification: e.target.value,
                    })
                  }
                  placeholder="e.g. O-Level, A-Level Certificate, Bachelor's"
                />
              </FormField>
            </div>
          </div>
        )}

        {/* Step 3: Program Selection */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              3. Program & Opportunity Selection
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="sel-opp"
                label="Opportunity"
                required
                className="sm:col-span-2"
              >
                <Select
                  value={opportunityId}
                  onValueChange={setOpportunityId}
                  disabled={IS_LIVE && Boolean(activeDraftId)}
                >
                  <SelectTrigger id="sel-opp">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {openOpportunities.map((opp) => (
                      <SelectItem key={opp.id} value={opp.id}>
                        {opp.title} (Deadline: {formatDate(opp.deadline)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="sel-prog" label="Program">
                <Input
                  id="sel-prog"
                  readOnly
                  value={selectedProgram?.name ?? "Songa Program"}
                />
              </FormField>

              <FormField id="sel-cohort" label="Preferred cohort">
                <Select
                  value={experience.preferredCohortId || "none"}
                  onValueChange={(v) =>
                    setExperience({
                      ...experience,
                      preferredCohortId: v === "none" ? undefined : v,
                    })
                  }
                >
                  <SelectTrigger id="sel-cohort">
                    <SelectValue placeholder="Next available cohort" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Next available cohort</SelectItem>
                    {cohorts
                      .filter((c) => c.activityId === selectedOpp?.activityId)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="sel-mode" label="Preferred mode">
                <Select
                  value={experience.preferredMode ?? "in_person"}
                  onValueChange={(v) =>
                    setExperience({
                      ...experience,
                      preferredMode: v as "in_person" | "online" | "hybrid",
                    })
                  }
                >
                  <SelectTrigger id="sel-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in_person">In person</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="hybrid">In person and online</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="sel-heard" label="How did you hear about Songa?">
                <Input
                  id="sel-heard"
                  value={experience.heardFrom ?? ""}
                  onChange={(e) =>
                    setExperience({ ...experience, heardFrom: e.target.value })
                  }
                  placeholder="e.g. School session, LinkedIn, Friend"
                />
              </FormField>
            </div>
          </div>
        )}

        {/* Step 4: Motivation */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-[#14265B]">
                4. Motivation Statement
              </h2>
              <Badge variant="orange">150–500 words each</Badge>
            </div>

            <FormField
              id="mot-why"
              label="Why are you applying for this opportunity?"
              required
            >
              <Textarea
                id="mot-why"
                rows={5}
                value={motivation.whyOpportunity}
                onChange={(e) =>
                  setMotivation({ ...motivation, whyOpportunity: e.target.value })
                }
              />
              <div className="text-right">{wordStatus(motivation.whyOpportunity)}</div>
            </FormField>

            <FormField
              id="mot-gain"
              label="What do you hope to gain from preparing with Songa?"
              required
            >
              <Textarea
                id="mot-gain"
                rows={5}
                value={motivation.whatToGain}
                onChange={(e) =>
                  setMotivation({ ...motivation, whatToGain: e.target.value })
                }
              />
              <div className="text-right">{wordStatus(motivation.whatToGain)}</div>
            </FormField>

            <FormField
              id="mot-serve"
              label="How will you use what you learn to serve others?"
              required
            >
              <Textarea
                id="mot-serve"
                rows={5}
                value={motivation.howToServe}
                onChange={(e) =>
                  setMotivation({ ...motivation, howToServe: e.target.value })
                }
              />
              <div className="text-right">{wordStatus(motivation.howToServe)}</div>
            </FormField>
          </div>
        )}

        {/* Step 5: Experience & Skills */}
        {step === 4 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              5. Relevant Experience &amp; Skills
            </h2>

            <FormField id="exp-lead" label="Leadership roles (school or community)">
              <Textarea
                id="exp-lead"
                rows={3}
                value={experience.leadershipRoles}
                onChange={(e) =>
                  setExperience({ ...experience, leadershipRoles: e.target.value })
                }
              />
            </FormField>

            <FormField id="exp-vol" label="Volunteering & community activities">
              <Textarea
                id="exp-vol"
                rows={3}
                value={experience.volunteering}
                onChange={(e) =>
                  setExperience({ ...experience, volunteering: e.target.value })
                }
              />
            </FormField>

            <div className="space-y-2">
              <p className="text-sm font-bold text-[#14265B]">Skills checklist</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {SKILL_OPTIONS.map((skill) => {
                  const checked = experience.skills.includes(skill);
                  return (
                    <div key={skill} className="flex items-center gap-2">
                      <Checkbox
                        id={`skill-${skill}`}
                        checked={checked}
                        onCheckedChange={(v) => {
                          const next = v
                            ? [...experience.skills, skill]
                            : experience.skills.filter((s) => s !== skill);
                          setExperience({ ...experience, skills: next });
                        }}
                      />
                      <label htmlFor={`skill-${skill}`} className="text-xs text-[#1E293B]">
                        {skill}
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>

            {isTechSisters && (
              <div className="space-y-3 rounded-[12px] border border-[#14265B]/20 bg-[#E6EAF4]/50 p-4">
                <p className="text-xs font-bold text-[#14265B] uppercase">
                  Tech Sisters Readiness Questions
                </p>
                <FormField id="ts-coding" label="Prior coding experience">
                  <Select
                    value={experience.codingExperience ?? "none"}
                    onValueChange={(v) =>
                      setExperience({
                        ...experience,
                        codingExperience: v as "none" | "beginner" | "intermediate",
                      })
                    }
                  >
                    <SelectTrigger id="ts-coding">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (complete beginner)</SelectItem>
                      <SelectItem value="beginner">Beginner (some HTML/CSS)</SelectItem>
                      <SelectItem value="intermediate">Intermediate</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <div className="flex flex-wrap gap-6">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="ts-dev"
                      checked={Boolean(experience.hasDeviceAccess)}
                      onCheckedChange={(v) =>
                        setExperience({
                          ...experience,
                          hasDeviceAccess: Boolean(v),
                        })
                      }
                    />
                    <label htmlFor="ts-dev" className="text-xs">
                      I have access to a laptop or computer for practice
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="ts-net"
                      checked={Boolean(experience.hasInternetAccess)}
                      onCheckedChange={(v) =>
                        setExperience({
                          ...experience,
                          hasInternetAccess: Boolean(v),
                        })
                      }
                    />
                    <label htmlFor="ts-net" className="text-xs">
                      I have access to reliable internet
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 6: Documents */}
        {step === 5 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              6. Supporting Documents
            </h2>
            {isMinor && (
              <div className="rounded-[10px] border border-[#EF863E] bg-[#FDEEE3] p-3 text-xs font-bold text-[#14265B]">
                Safeguarding requirement: Because you are aged 15–17, please
                attach a document under category &ldquo;Guardian Consent&rdquo;.
              </div>
            )}
            <FormField id="doc-cat" label="Document category">
              <Select
                value={docCategory}
                onValueChange={(v) =>
                  setDocCategory(v as UploadedDocument["category"])
                }
              >
                <SelectTrigger id="doc-cat" className="max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    "ID / Passport",
                    "Academic Transcript",
                    "Recommendation Letter",
                    "CV",
                    "Guardian Consent",
                    "Other",
                  ].map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FileUpload
              ownerId={user?.id ?? "usr_demo_applicant"}
              category={docCategory}
              documents={documents}
              onChange={setDocuments}
            />
          </div>
        )}

        {/* Step 7: Review */}
        {step === 6 && (
          <div className="space-y-5">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              7. Review &amp; Submit
            </h2>

            {[
              {
                title: "Personal Information",
                stepIdx: 0,
                lines: [
                  `${personal.firstName} ${personal.lastName} · ${personal.email}`,
                  `${personal.phone} · ${personal.city}, ${personal.country}`,
                  `Born: ${personal.dateOfBirth ? formatDate(personal.dateOfBirth) : "—"}`,
                  ...(isMinor && personal.guardian
                    ? [
                        `Parent or guardian: ${personal.guardian.guardianName} (${personal.guardian.relationship}) · ${personal.guardian.guardianPhone}`,
                      ]
                    : []),
                ],
              },
              {
                title: "Education",
                stepIdx: 1,
                lines: [
                  `${education.currentLevel} at ${education.institution || "—"} (${education.yearOrLevel || "—"})`,
                  `Qualification: ${education.highestQualification || "—"}`,
                ],
              },
              {
                title: "Program & Opportunity",
                stepIdx: 2,
                lines: [
                  selectedOpp?.title ?? "—",
                  `${selectedProgram?.name ?? "—"} · ${WAY_TO_LEARN[experience.preferredMode ?? "in_person"]}`,
                ],
              },
              {
                title: "Your motivation",
                stepIdx: 3,
                lines: [
                  `Why opportunity: ${countWords(motivation.whyOpportunity)} words`,
                  `What to gain: ${countWords(motivation.whatToGain)} words`,
                  `How to serve: ${countWords(motivation.howToServe)} words`,
                ],
              },
              {
                title: "Documents Attached",
                stepIdx: 5,
                lines:
                  documents.length > 0
                    ? documents.map((d) => `${d.name} (${d.category})`)
                    : ["None attached yet"],
              },
            ].map((section) => (
              <div
                key={section.title}
                className="flex items-start justify-between gap-4 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4"
              >
                <div className="space-y-1 text-xs text-[#1E293B]">
                  <p className="font-serif text-sm font-bold text-[#14265B]">
                    {section.title}
                  </p>
                  {section.lines.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleStepChange(section.stepIdx)}
                >
                  Edit
                </Button>
              </div>
            ))}

            <div className="flex items-start gap-2 rounded-[10px] border border-[#14265B]/20 bg-[#E6EAF4]/50 p-4">
              <Checkbox
                id="app-decl"
                checked={declaration}
                onCheckedChange={(v) => setDeclaration(Boolean(v))}
                className="mt-0.5"
              />
              <label
                htmlFor="app-decl"
                className="text-sm font-bold text-[#14265B] cursor-pointer"
              >
                The information I have provided is true and complete.
              </label>
            </div>
          </div>
        )}
      </MultiStepWizard>

      <ConfirmationDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
        title="Submit your application?"
        description="The program team will review it. You can follow the result in your account."
        confirmLabel="Submit application"
        onConfirm={handleSubmitConfirmed}
      />
    </div>
  );
}
