"use client";

import * as React from "react";
import { notFound } from "next/navigation";
import {
  Award,
  Briefcase,
  CheckCircle2,
  Trash2,
  Users,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { siteConfig } from "@/lib/config/site.config";
import { brandConfig } from "@/lib/config/brand.config";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate, formatRwf } from "@/lib/utils/formatters";
import { Logo } from "@/components/shared/Logo";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { DemoBadge, DemoBanner } from "@/components/shared/DemoMarkers";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { StatCard } from "@/components/dashboard/StatCard";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/States";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { NotificationDropdown } from "@/components/shared/NotificationDropdown";
import { UserAvatar } from "@/components/shared/UserAvatar";
import { CalendarView } from "@/components/shared/CalendarView";
import { FormField } from "@/components/forms/FormField";
import { FileUploadSimulated } from "@/components/forms/FileUploadSimulated";
import { MultiStepWizard } from "@/components/forms/MultiStepWizard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { UploadedDocument } from "@/types";

interface SampleRow {
  id: string;
  reference: string;
  applicant: string;
  program: string;
  status: string;
  submittedAt: string;
  budgetRwf: number;
}

const SAMPLE_ROWS: SampleRow[] = [
  {
    id: "1",
    reference: "SSF-2027-0001",
    applicant: "Aline Uwase (Fictional)",
    program: "Leadership Academy",
    status: "under_review",
    submittedAt: "2027-03-04T10:00:00Z",
    budgetRwf: 25000,
  },
  {
    id: "2",
    reference: "SSF-2027-0002",
    applicant: "Diane Ingabire (Fictional)",
    program: "Girls Initiative",
    status: "enrolled",
    submittedAt: "2027-03-02T14:00:00Z",
    budgetRwf: 35000,
  },
  {
    id: "3",
    reference: "SSF-2027-0003",
    applicant: "Eric Mugisha (Fictional)",
    program: "Leadership Academy",
    status: "accepted",
    submittedAt: "2027-02-28T09:30:00Z",
    budgetRwf: 40000,
  },
  {
    id: "4",
    reference: "SSF-2027-0004",
    applicant: "Sandrine Mutoni (Fictional)",
    program: "Girls Initiative",
    status: "information_required",
    submittedAt: "2027-02-20T16:15:00Z",
    budgetRwf: 18000,
  },
];

const CHART_DATA = [
  { name: "Bootcamp", applications: 18, enrolled: 10 },
  { name: "Career Compass", applications: 12, enrolled: 8 },
  { name: "Tech Sisters", applications: 15, enrolled: 9 },
];

export default function DevComponentsGalleryPage() {
  if (!siteConfig.demoMode) {
    notFound();
  }

  const db = useDemoStore((s) => s.db);
  const [selectedFilters, setSelectedFilters] = React.useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [wizardStep, setWizardStep] = React.useState(0);
  const [docs, setDocs] = React.useState<UploadedDocument[]>([]);
  const [notifications, setNotifications] = React.useState(
    db.notifications.slice(0, 4)
  );

  const columns: ColumnDef<SampleRow, unknown>[] = [
    { accessorKey: "reference", header: "Reference" },
    { accessorKey: "applicant", header: "Applicant" },
    { accessorKey: "program", header: "Program" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "submittedAt",
      header: "Submitted",
      cell: ({ row }) => formatDate(row.original.submittedAt),
    },
    {
      accessorKey: "budgetRwf",
      header: "Allocation",
      cell: ({ row }) => formatRwf(row.original.budgetRwf),
    },
  ];

  const filteredRows =
    selectedFilters.length === 0
      ? SAMPLE_ROWS
      : SAMPLE_ROWS.filter((r) => selectedFilters.includes(r.status));

  return (
    <div className="min-h-screen bg-[#F5F6FA]">
      <DemoBanner />
      <main id="main-content" className="mx-auto max-w-[1280px] space-y-10 px-4 py-8 sm:px-6">
        <PageHeader
          title="Phase 0 Component & Design System Gallery"
          description="Visual verification of Songa Scholars Foundation tokens, typography, contrast rules, and reusable components across all states."
          actions={
            <div className="flex items-center gap-2">
              <NotificationDropdown
                notifications={notifications}
                onMarkRead={(id) =>
                  setNotifications((prev) =>
                    prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                  )
                }
                onMarkAllRead={() =>
                  setNotifications((prev) =>
                    prev.map((n) => ({ ...n, read: true }))
                  )
                }
              />
              <PrimaryButton onClick={() => toast.success("Toast notification simulated!")}>
                Test Toast
              </PrimaryButton>
            </div>
          }
        />

        {/* Brand & Logos */}
        <section className="space-y-4">
          <SectionHeading
            eyebrow="Brand Identity"
            title="Logos, Palette & Typography"
            numberBadge="01"
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Light Surface Lockups (Placeholder SVGs)</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-6">
                <Logo variant="full" tone="dark" />
                <Logo variant="mark" tone="dark" />
                <Logo variant="full" tone="dark" subBrand="leadership-academy" />
              </CardContent>
            </Card>
            <Card className="bg-[#14265B] text-white border-[#14265B]">
              <CardHeader>
                <CardTitle className="text-white">Dark Blue Surface Lockups</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-6">
                <Logo variant="full" tone="light" />
                <Logo variant="mark" tone="light" />
                <Logo variant="full" tone="light" subBrand="girls-initiative" />
              </CardContent>
            </Card>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {[
              { name: "Brand Blue", hex: brandConfig.colors.brandBlue, dark: true },
              { name: "Brand Orange", hex: brandConfig.colors.brandOrange, dark: false },
              { name: "White", hex: brandConfig.colors.brandWhite, dark: false },
              { name: "BG Light", hex: brandConfig.colors.bgLight, dark: false },
              { name: "Blue 700", hex: brandConfig.colors.brandBlue700, dark: true },
              { name: "Orange 100", hex: brandConfig.colors.brandOrange100, dark: false },
            ].map((swatch) => (
              <div
                key={swatch.name}
                className="rounded-[12px] border border-[#E5E7EB] p-3 text-xs font-bold"
                style={{
                  backgroundColor: swatch.hex,
                  color: swatch.dark ? "#FFFFFF" : "#14265B",
                }}
              >
                <p>{swatch.name}</p>
                <p className="mt-1 font-mono">{swatch.hex}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Buttons & Status Badges */}
        <section className="space-y-4">
          <SectionHeading
            eyebrow="Controls & Feedback"
            title="Buttons, Avatars & Status Badges"
            numberBadge="02"
          />
          <Card>
            <CardContent className="space-y-5 pt-6">
              <div className="flex flex-wrap items-center gap-3">
                <PrimaryButton icon={<CheckCircle2 className="h-4 w-4" />}>
                  Primary Orange (Dark Blue Text)
                </PrimaryButton>
                <PrimaryButton loading>Loading State</PrimaryButton>
                <SecondaryButton>Secondary Dark</SecondaryButton>
                <Button variant="primaryDark">Dark Blue Action</Button>
                <Button
                  variant="destructive"
                  onClick={() => setConfirmOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Confirmation
                </Button>
                <UserAvatar firstName="Aline" lastName="Uwase" />
                <DemoBadge />
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  "draft",
                  "submitted",
                  "under_review",
                  "information_required",
                  "accepted",
                  "rejected",
                  "waitlisted",
                  "withdrawn",
                  "enrolled",
                  "open",
                  "closing_soon",
                  "coming_soon",
                ].map((status) => (
                  <StatusBadge key={status} status={status} />
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* StatCards & ChartCard */}
        <section className="space-y-4">
          <SectionHeading
            eyebrow="Dashboard Widgets"
            title="Stat Cards & Brand Charts"
            numberBadge="03"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Active Users"
              value={db.users.length}
              trend="60 seeded fictional accounts"
              trendTone="positive"
              icon={<Users className="h-5 w-5" />}
            />
            <StatCard
              label="Applications"
              value={db.applications.length}
              trend="Across all 9 workflow states"
              icon={<Briefcase className="h-5 w-5" />}
            />
            <StatCard
              label="Sample Allocation"
              value={formatRwf(6500000)}
              trend="Kigali program budget (Demo)"
              icon={<Award className="h-5 w-5" />}
            />
            <StatCard
              label="Coming in 2027"
              value={2}
              trend="Planned Leadership Academy courses"
              isDemo={false}
            />
          </div>

          <ChartCard
            title="Applications vs. Enrolled Cohort Sample"
            description="Uses Songa's brand chart palette (#14265B and #EF863E)."
          >
            <BarChart data={CHART_DATA}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
              <YAxis stroke="#64748B" fontSize={12} />
              <ChartTooltip />
              <Bar dataKey="applications" fill="#14265B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="enrolled" fill="#EF863E" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ChartCard>
        </section>

        {/* DataTable */}
        <section className="space-y-4">
          <SectionHeading
            eyebrow="Data Views"
            title="Responsive DataTable (Table on Desktop, Cards on Mobile)"
            numberBadge="04"
          />
          <DataTable
            data={filteredRows}
            columns={columns}
            enableSelection
            csvExport={{
              moduleName: "sample-applications",
              columns: [
                { header: "Reference", accessor: (r) => r.reference },
                { header: "Applicant", accessor: (r) => r.applicant },
                { header: "Program", accessor: (r) => r.program },
                { header: "Status", accessor: (r) => r.status },
              ],
            }}
            toolbarExtra={
              <FilterDropdown
                label="Status"
                options={[
                  { value: "under_review", label: "Under Review", count: 1 },
                  { value: "enrolled", label: "Enrolled", count: 1 },
                  { value: "accepted", label: "Accepted", count: 1 },
                  { value: "information_required", label: "Info Required", count: 1 },
                ]}
                selected={selectedFilters}
                onChange={setSelectedFilters}
              />
            }
            rowActions={(row) => (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => toast.info(`Selected ${row.reference}`)}
              >
                View
              </Button>
            )}
          />
        </section>

        {/* Forms, File Upload & Wizard */}
        <section className="space-y-4">
          <SectionHeading
            eyebrow="Forms & Workflows"
            title="Form Fields, Simulated Upload & Multi-Step Wizard"
            numberBadge="05"
          />
          <MultiStepWizard
            steps={[
              { id: "personal", title: "Personal" },
              { id: "documents", title: "Documents" },
              { id: "review", title: "Review" },
            ]}
            currentStep={wizardStep}
            onStepChange={setWizardStep}
            onSaveDraft={() => {
              toast.success("Draft saved in this demo.");
            }}
            onSubmit={() => {
              toast.success("Submission simulated in demo.");
            }}
          >
            {wizardStep === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="demo-name" label="Full Name" required hint="Enter your legal name">
                  <Input id="demo-name" placeholder="e.g. Aline Uwase" />
                </FormField>
                <FormField id="demo-error" label="Email (Error Demo)" required error="Enter a valid email address.">
                  <Input id="demo-error" defaultValue="invalid-email" />
                </FormField>
                <FormField id="demo-notes" label="Motivation Notes" className="sm:col-span-2">
                  <Textarea id="demo-notes" placeholder="Why preparation matters to you..." />
                </FormField>
                <div className="flex items-center gap-2">
                  <Checkbox id="demo-chk" />
                  <label htmlFor="demo-chk" className="text-sm font-medium">
                    Confirm demo consent
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="demo-sw" />
                  <label htmlFor="demo-sw" className="text-sm font-medium">
                    Email notifications (simulated)
                  </label>
                </div>
              </div>
            )}
            {wizardStep === 1 && (
              <FileUploadSimulated
                ownerId="usr_demo_applicant"
                category="ID / Passport"
                documents={docs}
                onChange={setDocs}
              />
            )}
            {wizardStep === 2 && (
              <p className="text-sm text-[#1E293B]">
                Review step ready. Attached simulated files: <strong>{docs.length}</strong>.
              </p>
            )}
          </MultiStepWizard>
        </section>

        {/* Calendar & States */}
        <section className="space-y-4">
          <SectionHeading
            eyebrow="Schedules & States"
            title="CalendarView, Tabs, Accordion & Feedback States"
            numberBadge="06"
          />
          <CalendarView
            items={db.events.slice(0, 5).map((e) => ({
              id: e.id,
              title: e.title,
              date: e.date,
              timeLabel: e.startTime,
            }))}
            onSelectItem={(item) => toast.info(`Event: ${item.title}`)}
          />

          <Tabs defaultValue="empty">
            <TabsList>
              <TabsTrigger value="empty">Empty State</TabsTrigger>
              <TabsTrigger value="loading">Loading State</TabsTrigger>
              <TabsTrigger value="error">Error State</TabsTrigger>
              <TabsTrigger value="accordion">Accordion</TabsTrigger>
            </TabsList>
            <TabsContent value="empty">
              <EmptyState
                title="No verified testimonials published yet"
                description="Our participants' stories are coming soon. We only share stories with the full consent of the people in them."
                action={<SecondaryButton>Share your Songa story</SecondaryButton>}
              />
            </TabsContent>
            <TabsContent value="loading">
              <LoadingState variant="cards" rows={3} />
            </TabsContent>
            <TabsContent value="error">
              <ErrorState
                message="Simulated API error triggered for testing."
                onRetry={() => toast.success("Retry triggered.")}
              />
            </TabsContent>
            <TabsContent value="accordion">
              <Accordion type="single" collapsible className="rounded-[12px] border border-[#E5E7EB] bg-white px-5">
                <AccordionItem value="item-1">
                  <AccordionTrigger>Who can join Songa programs?</AccordionTrigger>
                  <AccordionContent>
                    Young Africans aged 15–35, particularly those from humble backgrounds, who are willing to learn and grow.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </TabsContent>
          </Tabs>
        </section>

        <ConfirmationDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          variant="destructive"
          title="Delete demo record?"
          description="This demonstrates a destructive confirmation dialog with typed confirmation."
          typedConfirmationText="DELETE"
          confirmLabel="Delete record"
          onConfirm={() => {
            toast.success("Simulated delete confirmed.");
          }}
        />
      </main>
    </div>
  );
}
