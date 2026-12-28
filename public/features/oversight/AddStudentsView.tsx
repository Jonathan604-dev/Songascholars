"use client";

import * as React from "react";
import { Download, FileUp } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useStaffScope } from "@/features/coordinators/staff-portal";
import { studyToolsApi, type ImportResult } from "@/lib/api/study-tools-api";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { exportToCsv } from "@/lib/utils/csv";
import { readStudentList, STUDENT_LIST_COLUMNS } from "@/lib/utils/student-list";

const MAX_STUDENTS = 200;
const MAX_FILE_BYTES = 1_000_000;
const NO_CLASS = "none";

const OUTCOME: Record<ImportResult["outcome"], { label: string; variant: "success" | "info" | "danger" }> = {
  new: { label: "New account", variant: "success" },
  existing: { label: "Has an account", variant: "info" },
  skipped: { label: "Not added", variant: "danger" },
};

export function AddStudentsView() {
  const { cohorts } = useStaffScope();
  const [text, setText] = React.useState("");
  const [cohortId, setCohortId] = React.useState(NO_CLASS);
  const [guardiansAgreed, setGuardiansAgreed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [checked, setChecked] = React.useState<ImportResult[] | null>(null);
  const [done, setDone] = React.useState<{ results: ImportResult[]; emailsSent: boolean } | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const { students, problems } = React.useMemo(() => readStudentList(text), [text]);
  const tooMany = students.length > MAX_STUDENTS;

  /** What was checked no longer counts once the list or the class changes. */
  const change = (apply: () => void) => {
    apply();
    setChecked(null);
    setDone(null);
  };

  const send = async (preview: boolean) => {
    setBusy(true);
    try {
      const res = await studyToolsApi.importStudents({
        students,
        guardiansAgreed,
        preview,
        ...(cohortId !== NO_CLASS ? { cohortId } : {}),
      });
      if (preview) {
        setChecked(res.results);
        return;
      }
      setChecked(null);
      setDone({ results: res.results, emailsSent: res.emailsSent === true });
      setText("");
      await Promise.all([invalidateEntityCache("learning"), invalidateEntityCache("programs")]);
      const added = res.results.filter((r) => r.outcome !== "skipped").length;
      toast.success(`${added} ${added === 1 ? "student" : "students"} added.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add the students. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      toast.error("Save the Excel file as CSV first, or copy the rows and paste them below.");
    } else if (file.size > MAX_FILE_BYTES) {
      toast.error("This file is too big. Add at most 200 students at a time.");
    } else {
      const content = await file.text();
      change(() => setText(content));
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const saveTemplate = () =>
    exportToCsv(
      "students-example",
      [["Aline", "Example", "aline@example.com", "0780000000", "31/05/2004", "", ""]],
      STUDENT_LIST_COLUMNS.map((header, i) => ({ header, accessor: (row) => row[i] }))
    );

  const results = done?.results ?? checked;
  const willAdd = (checked ?? []).filter((r) => r.outcome !== "skipped").length;
  const links = (done?.results ?? []).filter((r) => r.setupLink);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg text-[#14265B]">1. Your list</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-[#64748B]">
            Copy the rows from Excel or Google Sheets and paste them here, or choose a CSV file. The
            columns are: {STUDENT_LIST_COLUMNS.join(", ")}. Write dates as day/month/year. Guardian
            columns are only for students under 18.
          </p>
          <div className="flex flex-wrap gap-2">
            <SecondaryButton type="button" size="sm" onClick={saveTemplate}>
              <Download className="h-4 w-4" />
              Example file
            </SecondaryButton>
            <SecondaryButton type="button" size="sm" onClick={() => fileRef.current?.click()}>
              <FileUp className="h-4 w-4" />
              Choose a CSV file
            </SecondaryButton>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,.xls,.xlsx,text/csv"
              className="hidden"
              aria-label="CSV file"
              onChange={(e) => void readFile(e.target.files?.[0])}
            />
          </div>
          <FormField id="student-list" label="Students">
            <Textarea
              id="student-list"
              rows={8}
              value={text}
              onChange={(e) => change(() => setText(e.target.value))}
              className="font-mono text-xs"
              spellCheck={false}
            />
          </FormField>
          {text.trim() && (
            <p className="text-sm font-semibold text-[#14265B]" aria-live="polite">
              {students.length} {students.length === 1 ? "student" : "students"} read
              {problems.length > 0 && `, ${problems.length} with a problem`}
            </p>
          )}
          {problems.length > 0 && (
            <ul className="max-h-48 space-y-1 overflow-y-auto text-sm text-[#B91C1C]">
              {problems.map((p) => (
                <li key={p.line}>
                  Line {p.line}: {p.message}
                </li>
              ))}
            </ul>
          )}
          {tooMany && (
            <p className="text-sm text-[#B91C1C]">Add at most {MAX_STUDENTS} students at a time.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg text-[#14265B]">2. Their class</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormField id="student-class" label="Class">
            <Select value={cohortId} onValueChange={(v) => change(() => setCohortId(v))}>
              <SelectTrigger id="student-class">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_CLASS}>No class, only make accounts</SelectItem>
                {cohorts.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} ({c.participantIds.length} of {c.capacity} places taken)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <label className="flex items-start gap-2.5 text-sm text-[#1E293B]">
            <Checkbox
              checked={guardiansAgreed}
              onCheckedChange={(v) => change(() => setGuardiansAgreed(v === true))}
              className="mt-0.5"
            />
            <span>
              A parent or guardian of every student under 18 in this list agreed that the student
              joins Songa Academy.
            </span>
          </label>
          <PrimaryButton
            type="button"
            loading={busy && !checked}
            disabled={busy || students.length === 0 || tooMany}
            onClick={() => void send(true)}
          >
            Check the list
          </PrimaryButton>
        </CardContent>
      </Card>

      {results && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg text-[#14265B]">
              {done ? "Done" : "3. Look before you add"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {done && links.length > 0 && (
              <div className="space-y-3 rounded-[10px] border border-[#EF863E] p-4 text-sm text-[#1E293B]">
                <p>
                  {done.emailsSent
                    ? "Each new student gets an email with a link to choose a password. You can also give them the links yourself."
                    : "Emails are not set up, so give each new student their own link to choose a password."}{" "}
                  A link works once, for 7 days. Save the links now: they are not shown again.
                </p>
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() =>
                    exportToCsv("student-links", links, [
                      { header: "Name", accessor: (r) => r.name },
                      { header: "Email", accessor: (r) => r.email },
                      { header: "Link to choose a password", accessor: (r) => r.setupLink },
                    ])
                  }
                >
                  <Download className="h-4 w-4" />
                  Save the links
                </PrimaryButton>
              </div>
            )}
            <ul className="divide-y divide-[#E5E7EB]">
              {results.map((r, i) => (
                <li key={`${r.email}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#14265B]">{r.name}</p>
                    <p className="break-all text-xs text-[#64748B]">{r.email}</p>
                    {r.outcome === "skipped" && <p className="text-xs text-[#B91C1C]">{r.message}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={OUTCOME[r.outcome].variant}>{OUTCOME[r.outcome].label}</Badge>
                    {r.enrolled && <Badge variant="neutral">In the class</Badge>}
                  </div>
                </li>
              ))}
            </ul>
            {checked && (
              <PrimaryButton
                type="button"
                loading={busy}
                disabled={busy || willAdd === 0}
                onClick={() => void send(false)}
              >
                Add {willAdd} {willAdd === 1 ? "student" : "students"}
              </PrimaryButton>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
