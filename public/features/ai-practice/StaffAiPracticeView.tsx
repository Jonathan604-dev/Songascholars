"use client";

import * as React from "react";
import Link from "next/link";
import { Edit3, LifeBuoy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AiMessages } from "@/features/ai-practice/AiChat";
import { SCENARIO_TEMPLATES } from "@/features/ai-practice/scenario-templates";
import { ProgramSelect, errorText } from "@/features/coordinators/GuidanceShared";
import {
  aiPracticeApi,
  type AiConversation,
  type AiSetup,
  type PracticeScenario,
} from "@/lib/api/ai-practice-api";
import { formatDate } from "@/lib/utils/formatters";

type Concern = AiSetup["concerns"][number];

export function StaffAiPracticeView() {
  const [setup, setSetup] = React.useState<AiSetup | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [chosenProgram, setChosenProgram] = React.useState("");

  const reload = React.useCallback(
    () =>
      aiPracticeApi
        .getSetup()
        .then(setSetup)
        .catch((err) => setError(errorText(err, "Could not load this page."))),
    []
  );
  React.useEffect(() => {
    void reload();
  }, [reload]);

  if (error) {
    return (
      <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
        {error}
      </p>
    );
  }
  if (!setup) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }
  if (!setup.available) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-[#64748B]">
          AI Practice is not switched on yet. Please ask your technical person to finish the setup.
        </CardContent>
      </Card>
    );
  }

  const programId = chosenProgram || setup.programs[0]?.id || "";
  const settings = setup.settings.find((s) => s.programId === programId);
  return (
    <div className="space-y-8">
      {!setup.connected && (
        <p className="rounded-[10px] border border-[#EF863E] px-4 py-3 text-sm text-[#14265B] dark:text-slate-100">
          The AI account is not connected yet. You can prepare everything here, and students will see
          it after the account key is added to the server.
        </p>
      )}
      <ProgramSelect programs={setup.programs} value={programId} onChange={setChosenProgram} />
      {settings ? (
        <>
          <Concerns
            concerns={setup.concerns.filter((c) => c.programId === programId)}
            reload={reload}
          />
          <Settings key={`settings-${programId}`} settings={settings} reload={reload} />
          <Scenarios
            programId={programId}
            scenarios={setup.scenarios.filter((s) => s.programId === programId)}
            reload={reload}
          />
        </>
      ) : (
        <p className="text-sm text-[#64748B]">You are not assigned to a program yet.</p>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">{children}</h2>
  );
}

function Concerns({ concerns, reload }: { concerns: Concern[]; reload: () => Promise<void> }) {
  const [open, setOpen] = React.useState<Concern | null>(null);
  const [chat, setChat] = React.useState<AiConversation | null>(null);
  const [saving, setSaving] = React.useState(false);
  if (concerns.length === 0) return null;

  const read = async (concern: Concern) => {
    setOpen(concern);
    setChat(null);
    try {
      setChat(await aiPracticeApi.getConversation(concern.id));
    } catch (err) {
      setOpen(null);
      toast.error(errorText(err, "Could not open this chat."));
    }
  };

  return (
    <section className="space-y-3">
      <SectionTitle>Students who may need help</SectionTitle>
      <p className="max-w-2xl text-sm text-[#64748B]">
        The AI marked these chats because a message suggested danger. It can miss things or be
        wrong, so please read the chat and follow your safeguarding steps.
      </p>
      <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
        {concerns.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <LifeBuoy
                className={`h-5 w-5 shrink-0 ${c.reviewed ? "text-[#94A3B8]" : "text-[#B91C1C]"}`}
              />
              <div>
                <Link
                  href={`/coordinator/participants/${c.studentId}`}
                  className="text-sm font-semibold text-[#14265B] hover:underline dark:text-slate-100"
                >
                  {c.studentName}
                </Link>
                <p className="text-xs text-[#64748B]">
                  {formatDate(c.updatedAt)}, {c.reviewed ? "checked" : "not checked yet"}
                </p>
              </div>
            </div>
            <SecondaryButton type="button" size="sm" onClick={() => void read(c)}>
              Read chat
            </SecondaryButton>
          </li>
        ))}
      </ul>
      <Dialog open={open !== null} onOpenChange={(isOpen) => !isOpen && setOpen(null)}>
        <DialogContent className="max-h-[88dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{open?.studentName}</DialogTitle>
            <DialogDescription>{open?.title}</DialogDescription>
          </DialogHeader>
          {chat ? (
            <AiMessages messages={chat.messages} aiName="AI" />
          ) : (
            <Skeleton className="h-32 w-full rounded-xl" />
          )}
          <DialogFooter>
            <SecondaryButton type="button" onClick={() => setOpen(null)}>
              Close
            </SecondaryButton>
            {open && !open.reviewed && (
              <PrimaryButton
                type="button"
                loading={saving}
                disabled={!chat || saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await aiPracticeApi.markReviewed(open.id);
                    setOpen(null);
                    await reload();
                  } catch (err) {
                    toast.error(errorText(err, "Could not save."));
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                Mark as checked
              </PrimaryButton>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Settings({
  settings,
  reload,
}: {
  settings: AiSetup["settings"][number];
  reload: () => Promise<void>;
}) {
  const [enabled, setEnabled] = React.useState(settings.enabled);
  const [allowMinors, setAllowMinors] = React.useState(settings.allowMinors);
  const [daily, setDaily] = React.useState(String(settings.dailyLimit));
  const [monthly, setMonthly] = React.useState(String(settings.monthlyLimit));
  const [saving, setSaving] = React.useState(false);

  const save = async () => {
    const dailyLimit = Number(daily);
    const monthlyLimit = Number(monthly);
    if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 500) {
      return void toast.error("Messages per student must be from 1 to 500.");
    }
    if (!Number.isInteger(monthlyLimit) || monthlyLimit < 1 || monthlyLimit > 1_000_000) {
      return void toast.error("Messages per month must be from 1 to 1,000,000.");
    }
    setSaving(true);
    try {
      await aiPracticeApi.saveSettings(settings.programId, {
        enabled,
        allowMinors,
        dailyLimit,
        monthlyLimit,
      });
      toast.success("Settings saved.");
      await reload();
    } catch (err) {
      toast.error(errorText(err, "Could not save the settings."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <SectionTitle>Settings</SectionTitle>
      <Card>
        <CardContent className="space-y-4 p-5">
          <label
            htmlFor="ai-enabled"
            className="flex items-center gap-3 text-sm font-semibold text-[#14265B] dark:text-slate-100"
          >
            <Switch id="ai-enabled" checked={enabled} onCheckedChange={setEnabled} />
            Students can use the AI
          </label>
          <div className="space-y-1">
            <label
              htmlFor="ai-minors"
              className="flex items-center gap-3 text-sm font-semibold text-[#14265B] dark:text-slate-100"
            >
              <Switch id="ai-minors" checked={allowMinors} onCheckedChange={setAllowMinors} />
              Include students under 18
            </label>
            <p className="max-w-2xl text-xs text-[#64748B]">
              Turn this on only if parents or guardians agreed. Their messages go to an outside AI
              company, without names or contact details. Students with no date of birth count as
              under 18.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="ai-daily" label="Messages per student each day" required>
              <Input
                id="ai-daily"
                type="number"
                min={1}
                max={500}
                value={daily}
                onChange={(e) => setDaily(e.target.value)}
              />
            </FormField>
            <FormField id="ai-monthly" label="Messages for the whole program each month" required>
              <Input
                id="ai-monthly"
                type="number"
                min={1}
                max={1000000}
                value={monthly}
                onChange={(e) => setMonthly(e.target.value)}
              />
            </FormField>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#475569] dark:text-slate-300">
              This month: {settings.messagesThisMonth} messages from {settings.studentsThisMonth}{" "}
              {settings.studentsThisMonth === 1 ? "student" : "students"}
            </p>
            <PrimaryButton type="button" size="sm" loading={saving} onClick={() => void save()}>
              Save settings
            </PrimaryButton>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

type Draft = Omit<PracticeScenario, "id" | "criteria"> & { id: string | null; criteria: string };

function Scenarios({
  programId,
  scenarios,
  reload,
}: {
  programId: string;
  scenarios: PracticeScenario[];
  reload: () => Promise<void>;
}) {
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [deleting, setDeleting] = React.useState<PracticeScenario | null>(null);
  const [saving, setSaving] = React.useState<PracticeScenario["status"] | null>(null);

  const save = async (status: PracticeScenario["status"]) => {
    if (!draft) return;
    const { id, criteria: lines, ...rest } = draft;
    const criteria = lines
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (rest.title.trim().length < 3) return void toast.error("Give the practice a name.");
    if (rest.situation.trim().length < 10) return void toast.error("Describe the situation.");
    if (rest.aiRole.trim().length < 5) return void toast.error("Describe who the AI plays.");
    if (rest.openingLine.trim().length < 2) return void toast.error("Write the first line.");
    if (criteria.length < 1 || criteria.length > 8 || criteria.some((c) => c.length < 3)) {
      return void toast.error("Write 1 to 8 skills, one on each line.");
    }
    setSaving(status);
    try {
      await aiPracticeApi.saveScenario(id, { ...rest, criteria, status });
      toast.success(status === "published" ? "Students can use this practice." : "Saved as a draft.");
      setDraft(null);
      await reload();
    } catch (err) {
      toast.error(errorText(err, "Could not save the practice."));
    } finally {
      setSaving(null);
    }
  };

  const create = (template?: (typeof SCENARIO_TEMPLATES)[number]) =>
    setDraft({
      id: null,
      programId,
      status: "draft",
      title: template?.title ?? "",
      situation: template?.situation ?? "",
      aiRole: template?.aiRole ?? "",
      openingLine: template?.openingLine ?? "",
      criteria: template?.criteria.join("\n") ?? "",
    });
  const unused = SCENARIO_TEMPLATES.filter((t) => !scenarios.some((s) => s.title === t.title));

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle>Practice conversations</SectionTitle>
        <PrimaryButton type="button" size="sm" onClick={() => create()}>
          <Plus className="h-4 w-4" />
          <span>New practice</span>
        </PrimaryButton>
      </div>
      {unused.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-[#64748B]">
          Start from an example:
          {unused.map((t) => (
            <SecondaryButton key={t.title} type="button" size="sm" onClick={() => create(t)}>
              {t.title}
            </SecondaryButton>
          ))}
        </div>
      )}
      {scenarios.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[#64748B]">
            No practice conversations yet.
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3">
          {scenarios.map((s) => (
            <li key={s.id}>
              <Card>
                <CardContent className="flex flex-wrap items-start justify-between gap-3 p-5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-[#14265B] dark:text-slate-100">{s.title}</h3>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="text-sm text-[#475569] dark:text-slate-300">{s.situation}</p>
                  </div>
                  <div className="flex gap-2">
                    <SecondaryButton
                      type="button"
                      size="sm"
                      onClick={() => setDraft({ ...s, criteria: s.criteria.join("\n") })}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </SecondaryButton>
                    <SecondaryButton type="button" size="sm" onClick={() => setDeleting(s)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </SecondaryButton>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit practice" : "New practice"}</DialogTitle>
            <DialogDescription>
              Students see the name, situation and skills. The AI also follows the role you describe.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <FormField id="sc-title" label="Name" required>
                <Input
                  id="sc-title"
                  maxLength={200}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </FormField>
              <FormField id="sc-situation" label="Situation" required>
                <Textarea
                  id="sc-situation"
                  rows={3}
                  maxLength={2000}
                  value={draft.situation}
                  onChange={(e) => setDraft({ ...draft, situation: e.target.value })}
                />
              </FormField>
              <FormField id="sc-role" label="Who the AI plays" required>
                <Textarea
                  id="sc-role"
                  rows={2}
                  maxLength={1000}
                  value={draft.aiRole}
                  onChange={(e) => setDraft({ ...draft, aiRole: e.target.value })}
                />
              </FormField>
              <FormField id="sc-opening" label="First line the AI says" required>
                <Input
                  id="sc-opening"
                  maxLength={500}
                  value={draft.openingLine}
                  onChange={(e) => setDraft({ ...draft, openingLine: e.target.value })}
                />
              </FormField>
              <FormField id="sc-criteria" label="Skills to give feedback on, one on each line" required>
                <Textarea
                  id="sc-criteria"
                  rows={4}
                  value={draft.criteria}
                  onChange={(e) => setDraft({ ...draft, criteria: e.target.value })}
                />
              </FormField>
            </div>
          )}
          <DialogFooter>
            <SecondaryButton
              type="button"
              loading={saving === "draft"}
              disabled={saving !== null}
              onClick={() => void save("draft")}
            >
              {draft?.status === "published" ? "Hide from students" : "Save as draft"}
            </SecondaryButton>
            <PrimaryButton
              type="button"
              loading={saving === "published"}
              disabled={saving !== null}
              onClick={() => void save("published")}
            >
              {draft?.status === "published" ? "Save changes" : "Show to students"}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this practice?"
        description={`Students can no longer use "${deleting?.title ?? ""}". Their past feedback stays.`}
        confirmLabel="Delete practice"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await aiPracticeApi.deleteScenario(deleting.id);
            toast.success("Practice deleted.");
            setDeleting(null);
            await reload();
          } catch (err) {
            toast.error(errorText(err, "Could not delete the practice."));
          }
        }}
      />
    </section>
  );
}
