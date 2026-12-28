import type {
  PermissionAction,
  PermissionModule,
  PermissionScope,
  RoleKey,
} from "../types/index.js";

export interface SeedProgramDefinition {
  slug: string;
  name: string;
  shortName: string;
  audience: string;
  description: string;
  mission: string;
  status: "active";
}

export interface SeedActivityDefinition {
  programSlug: string;
  name: string;
  description: string;
  status: "active" | "planned" | "completed";
  plannedYear: number | null;
  type: "bootcamp" | "school_sessions" | "course" | "training" | "social_enterprise";
}

export interface SeedRolePermissionRow {
  role: RoleKey;
  module: PermissionModule;
  actions: PermissionAction[];
  scope: PermissionScope;
}

export const CANONICAL_PROGRAMS: SeedProgramDefinition[] = [
  {
    slug: "leadership-academy",
    name: "Songa Leadership Academy",
    shortName: "Leadership Academy",
    audience: "Young men and women (ages 15–35)",
    description:
      "Songa Leadership Academy is Songa Scholars Foundation's program for both young men and women. It prepares young Africans to develop their leadership abilities, personal skills, and readiness to pursue meaningful opportunities.",
    mission:
      "Preparing young Africans to lead with clarity, confidence and purpose.",
    status: "active",
  },
  {
    slug: "girls-initiative",
    name: "Songa Girls Initiative",
    shortName: "Girls Initiative",
    audience: "Girls and young women (ages 15–35)",
    description:
      "Songa Girls Initiative focuses specifically on girls and young women, recognizing the unique challenges they face in accessing opportunities. It equips them with practical skills and confidence to create their own opportunities.",
    mission:
      "Equipping young women with the skills and confidence to create their own opportunities.",
    status: "active",
  },
];

export const CANONICAL_ACTIVITIES: SeedActivityDefinition[] = [
  {
    programSlug: "leadership-academy",
    name: "Leadership Academy Bootcamp",
    description: "Leadership and personal development",
    status: "active",
    plannedYear: null,
    type: "bootcamp",
  },
  {
    programSlug: "leadership-academy",
    name: "Career Compass",
    description: "Career guidance sessions in secondary schools",
    status: "active",
    plannedYear: null,
    type: "school_sessions",
  },
  {
    programSlug: "leadership-academy",
    name: "Communication and Public Speaking Course",
    description: "Communication and public speaking skills",
    status: "planned",
    plannedYear: 2027,
    type: "course",
  },
  {
    programSlug: "leadership-academy",
    name: "Career Readiness Program",
    description: "Preparing young people for the world of work",
    status: "planned",
    plannedYear: 2027,
    type: "course",
  },
  {
    programSlug: "girls-initiative",
    name: "Tech Sisters",
    description: "Front-end and back-end web development training",
    status: "active",
    plannedYear: null,
    type: "training",
  },
  {
    programSlug: "girls-initiative",
    name: "Girls' Scrunchies Business",
    description: "A side project supporting Songa's financial sustainability",
    status: "active",
    plannedYear: null,
    type: "social_enterprise",
  },
];

const ALL_ACTIONS: PermissionAction[] = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
  "manage",
];

type RoleMatrixConfig = Record<
  RoleKey,
  Partial<Record<PermissionModule, { actions: PermissionAction[]; scope: PermissionScope }>>
>;

export const DEFAULT_PERMISSION_MATRIX: RoleMatrixConfig = {
  applicant: {
    programs: { actions: ["view"], scope: "all" },
    opportunities: { actions: ["view"], scope: "all" },
    applications: { actions: ["view", "create", "edit"], scope: "own" },
    events: { actions: ["view"], scope: "all" },
    settings: { actions: ["view", "edit"], scope: "own" },
  },
  participant: {
    programs: { actions: ["view"], scope: "own" },
    opportunities: { actions: ["view"], scope: "all" },
    participants: { actions: ["view"], scope: "own" },
    training: { actions: ["view"], scope: "own" },
    attendance: { actions: ["view"], scope: "own" },
    materials: { actions: ["view"], scope: "own" },
    assignments: { actions: ["view", "create", "edit"], scope: "own" },
    assessments: { actions: ["view"], scope: "own" },
    certificates: { actions: ["view"], scope: "own" },
    events: { actions: ["view"], scope: "all" },
    settings: { actions: ["view", "edit"], scope: "own" },
  },
  mentor: {
    programs: { actions: ["view"], scope: "assigned" },
    opportunities: { actions: ["view"], scope: "all" },
    participants: { actions: ["view"], scope: "assigned" },
    training: { actions: ["view", "create", "edit"], scope: "assigned" },
    attendance: { actions: ["view", "create", "edit"], scope: "assigned" },
    materials: { actions: ["view", "create", "edit", "delete"], scope: "assigned" },
    assignments: { actions: ["view", "create", "edit", "delete"], scope: "assigned" },
    assessments: { actions: ["view", "create", "edit", "delete"], scope: "assigned" },
    events: { actions: ["view"], scope: "all" },
    messages: { actions: ["view", "create"], scope: "assigned" },
    reports: { actions: ["view"], scope: "assigned" },
    settings: { actions: ["view", "edit"], scope: "own" },
  },
  coordinator: {
    programs: { actions: ["view"], scope: "assigned" },
    opportunities: { actions: ["view", "create", "edit"], scope: "assigned" },
    applications: { actions: ["view", "edit"], scope: "assigned" },
    participants: { actions: ["view", "edit"], scope: "assigned" },
    training: { actions: ["view", "create", "edit"], scope: "assigned" },
    attendance: { actions: ["view", "create", "edit"], scope: "assigned" },
    materials: { actions: ["view", "create", "edit", "delete"], scope: "assigned" },
    assignments: { actions: ["view", "create", "edit", "delete"], scope: "assigned" },
    assessments: { actions: ["view", "create", "edit", "delete"], scope: "assigned" },
    certificates: { actions: ["view", "approve"], scope: "assigned" },
    events: { actions: ["view", "create", "edit"], scope: "assigned" },
    reports: { actions: ["view", "export"], scope: "assigned" },
    staff: { actions: ["view"], scope: "assigned" },
    settings: { actions: ["view", "edit"], scope: "own" },
  },
  manager: {
    programs: { actions: ["view", "create", "edit"], scope: "assigned" },
    opportunities: { actions: ["view", "create", "edit", "approve"], scope: "all" },
    applications: { actions: ["view", "approve", "export"], scope: "assigned" },
    participants: { actions: ["view", "export"], scope: "assigned" },
    training: { actions: ["view", "export"], scope: "assigned" },
    attendance: { actions: ["view", "export"], scope: "assigned" },
    materials: { actions: ["view"], scope: "assigned" },
    assignments: { actions: ["view"], scope: "assigned" },
    assessments: { actions: ["view"], scope: "assigned" },
    certificates: { actions: ["view", "approve"], scope: "assigned" },
    events: { actions: ["view", "create", "edit"], scope: "all" },
    budgets: { actions: ["view"], scope: "assigned" },
    reports: { actions: ["view", "export"], scope: "assigned" },
    staff: { actions: ["view", "edit"], scope: "assigned" },
    settings: { actions: ["view", "edit"], scope: "own" },
  },
  content_editor: {
    programs: { actions: ["view", "edit"], scope: "all" },
    opportunities: { actions: ["view", "create", "edit"], scope: "all" },
    events: { actions: ["view", "create", "edit", "delete"], scope: "all" },
    content: { actions: ["view", "create", "edit", "delete", "approve"], scope: "all" },
    media: { actions: ["view", "create", "edit", "delete", "approve"], scope: "all" },
    newsletter: { actions: ["view", "create", "edit", "delete", "approve"], scope: "all" },
    messages: { actions: ["view", "edit"], scope: "all" },
    shop: { actions: ["view", "edit"], scope: "all" },
    reports: { actions: ["view"], scope: "all" },
    settings: { actions: ["view", "edit"], scope: "own" },
  },
  finance: {
    programs: { actions: ["view"], scope: "all" },
    finance: { actions: ["view", "create", "edit", "export"], scope: "all" },
    budgets: { actions: ["view", "create", "edit", "export"], scope: "all" },
    shop: { actions: ["view", "create", "edit", "export"], scope: "all" },
    reports: { actions: ["view", "export"], scope: "all" },
    settings: { actions: ["view", "edit"], scope: "own" },
  },
  admin: {
    programs: { actions: ["view", "create", "edit", "delete"], scope: "all" },
    opportunities: { actions: ["view", "create", "edit", "delete"], scope: "all" },
    applications: { actions: ["view", "approve", "export"], scope: "all" },
    participants: { actions: ["view", "edit", "export"], scope: "all" },
    training: { actions: ["view", "create", "edit"], scope: "all" },
    attendance: { actions: ["view"], scope: "all" },
    materials: { actions: ["view", "create", "edit", "delete"], scope: "all" },
    assignments: { actions: ["view", "create", "edit", "delete"], scope: "all" },
    assessments: { actions: ["view", "create", "edit", "delete"], scope: "all" },
    certificates: { actions: ["view", "approve"], scope: "all" },
    events: { actions: ["view", "create", "edit", "delete"], scope: "all" },
    content: { actions: ["view"], scope: "all" },
    media: { actions: ["view"], scope: "all" },
    newsletter: { actions: ["view"], scope: "all" },
    messages: { actions: ["view", "edit"], scope: "all" },
    finance: { actions: ["view"], scope: "all" },
    budgets: { actions: ["view"], scope: "all" },
    shop: { actions: ["view"], scope: "all" },
    reports: { actions: ["view", "export"], scope: "all" },
    users: { actions: ["view", "create", "edit"], scope: "all" },
    roles: { actions: ["view", "edit"], scope: "all" },
    staff: { actions: ["view", "create", "edit"], scope: "all" },
    settings: { actions: ["view", "edit"], scope: "all" },
    audit: { actions: ["view"], scope: "all" },
  },
  super_admin: {
    programs: { actions: ALL_ACTIONS, scope: "all" },
    opportunities: { actions: ALL_ACTIONS, scope: "all" },
    applications: { actions: ALL_ACTIONS, scope: "all" },
    participants: { actions: ALL_ACTIONS, scope: "all" },
    training: { actions: ALL_ACTIONS, scope: "all" },
    attendance: { actions: ALL_ACTIONS, scope: "all" },
    materials: { actions: ALL_ACTIONS, scope: "all" },
    assignments: { actions: ALL_ACTIONS, scope: "all" },
    assessments: { actions: ALL_ACTIONS, scope: "all" },
    certificates: { actions: ALL_ACTIONS, scope: "all" },
    events: { actions: ALL_ACTIONS, scope: "all" },
    content: { actions: ALL_ACTIONS, scope: "all" },
    media: { actions: ALL_ACTIONS, scope: "all" },
    newsletter: { actions: ALL_ACTIONS, scope: "all" },
    messages: { actions: ALL_ACTIONS, scope: "all" },
    finance: { actions: ALL_ACTIONS, scope: "all" },
    budgets: { actions: ALL_ACTIONS, scope: "all" },
    shop: { actions: ALL_ACTIONS, scope: "all" },
    reports: { actions: ALL_ACTIONS, scope: "all" },
    users: { actions: ALL_ACTIONS, scope: "all" },
    roles: { actions: ALL_ACTIONS, scope: "all" },
    staff: { actions: ALL_ACTIONS, scope: "all" },
    settings: { actions: ALL_ACTIONS, scope: "all" },
    audit: { actions: ["view", "export"], scope: "all" },
  },
};

export function flattenPermissionMatrix(
  matrix: RoleMatrixConfig = DEFAULT_PERMISSION_MATRIX
): SeedRolePermissionRow[] {
  const rows: SeedRolePermissionRow[] = [];
  for (const [role, modules] of Object.entries(matrix) as [
    RoleKey,
    Partial<Record<PermissionModule, { actions: PermissionAction[]; scope: PermissionScope }>>,
  ][]) {
    for (const [module, config] of Object.entries(modules) as [
      PermissionModule,
      { actions: PermissionAction[]; scope: PermissionScope },
    ][]) {
      rows.push({
        role,
        module,
        actions: [...config.actions],
        scope: config.scope,
      });
    }
  }
  return rows;
}

export const DEFAULT_PUBLIC_SITE_CONTENT = {
  hero: {
    eyebrow: "SONGA SCHOLARS FOUNDATION · KIGALI, RWANDA",
    headline: "Prepare Today. Lead Tomorrow.",
    supportingText:
      "Empowering young Africans with the skills, confidence, character and leadership to recognize opportunities, pursue their ambitions and create meaningful impact.",
    primaryCtaLabel: "Explore Our Programs",
    primaryCtaHref: "/programs",
    secondaryCtaLabel: "Discover Songa",
    secondaryCtaHref: "/about",
  },
  announcementBar: {
    enabled: false,
    text: "Applications are open for upcoming Songa cohorts in Kigali.",
    linkLabel: "View Opportunities",
    linkHref: "/opportunities",
  },
  aboutStrip: {
    whatWeDo: {
      title: "What we do",
      body: "Songa Scholars Foundation prepares young Africans for lives of purpose, service and impact by developing their skills, character and leadership.",
    },
    whyWeExist: {
      title: "Why we exist",
      body: "Many young Africans have the potential to succeed but lack awareness of opportunities, preparation, mentorship, guidance, skills and networks. Songa bridges this gap.",
    },
    whoWeServe: {
      title: "Who we serve",
      body: "Young Africans aged 15–35, particularly those from humble backgrounds, who are willing to learn, grow and prepare for meaningful opportunities.",
    },
  },
  vision:
    "A generation of prepared young Africans who lead with integrity, serve with compassion, solve meaningful problems, and create opportunities that transform their communities and the continent.",
  mission: "To prepare young Africans to navigate life and opportunities.",
  philosophy: {
    eyebrow: "OUR PHILOSOPHY",
    title: "Preparation Before Opportunity",
    text: "Songa believes in learning, taking ownership, serving others, working together, and multiplying impact by helping others grow.",
    principles: [
      "Learning",
      "Taking ownership",
      "Serving others",
      "Working together",
      "Multiplying impact by helping others grow",
    ],
  },
  sixGaps: [
    "Awareness of opportunities",
    "Adequate preparation",
    "Mentorship",
    "Guidance",
    "Skills",
    "Networks",
  ],
  threeOutcomes: ["Recognize", "Pursue", "Maximize"],
  coreValues: [
    {
      id: "hope",
      title: "Hope",
      description: "We believe every young person's potential is worth preparing.",
      icon: "Sunrise",
    },
    {
      id: "integrity",
      title: "Integrity",
      description: "We do what is right, honestly and consistently.",
      icon: "ShieldCheck",
    },
    {
      id: "service",
      title: "Service",
      description: "We grow so that we can serve others and our communities.",
      icon: "HeartHandshake",
    },
    {
      id: "collaboration",
      title: "Collaboration",
      description: "We achieve more by learning and working together.",
      icon: "Users",
    },
    {
      id: "excellence",
      title: "Excellence",
      description: "We give our best in preparation and in everything we do.",
      icon: "Award",
    },
  ],
  approachPillars: [
    {
      title: "Prepare skills",
      description:
        "Equip young people with practical personal, leadership, and technical capabilities before opportunities arrive.",
    },
    {
      title: "Build character",
      description:
        "Nurture integrity, ownership, and hope so scholars act with consistency and purpose.",
    },
    {
      title: "Develop leadership",
      description:
        "Strengthen clarity, confidence, and service-oriented leadership in schools and communities.",
    },
    {
      title: "Connect to opportunities",
      description:
        "Bridge awareness, mentorship, guidance, and networks so young Africans can recognize and pursue openings.",
    },
    {
      title: "Multiply impact",
      description:
        "Encourage every prepared scholar to serve others and help peers grow alongside them.",
    },
  ],
  featureFlags: {
    showTeamSection: false,
    showHistorySection: false,
  },
  faq: [
    {
      id: "faq-1",
      question: "Who can join Songa programs?",
      answer:
        "Young Africans aged 15–35, particularly those from humble backgrounds, who are willing to learn and grow. Some activities, such as Tech Sisters, are for girls and young women.",
    },
    {
      id: "faq-2",
      question: "Where is Songa based?",
      answer: "Kigali, Rwanda.",
    },
    {
      id: "faq-3",
      question: "What programs does Songa run?",
      answer:
        "Songa Leadership Academy (Leadership Academy Bootcamp and Career Compass) and Songa Girls Initiative (Tech Sisters and the Girls' Scrunchies Business).",
    },
    {
      id: "faq-4",
      question: "Do I need to pay to apply?",
      answer:
        "Each opportunity page states its requirements. Contact Songa if anything is unclear.",
    },
    {
      id: "faq-5",
      question: "I am under 18. Can I apply?",
      answer:
        "Yes, if you are 15–17, with the consent of your parent or guardian.",
    },
    {
      id: "faq-6",
      question: "Can my school host a Career Compass session?",
      answer:
        'Yes. Use the contact form and choose "Programs", or email songascholars@gmail.com.',
    },
    {
      id: "faq-7",
      question: "How can I volunteer or become a mentor?",
      answer: "Visit Get Involved.",
    },
    {
      id: "faq-8",
      question: "How can I buy a Songa scrunchie?",
      answer:
        "Visit the Shop page and send an order enquiry. Purchases support Songa's financial sustainability.",
    },
    {
      id: "faq-9",
      question:
        "When will the Communication and Public Speaking Course and Career Readiness Program start?",
      answer:
        'They are planned for 2027. Use "Notify me" on their pages.',
    },
    {
      id: "faq-10",
      question: "How do I contact Songa?",
      answer:
        "Email songascholars@gmail.com or follow us on LinkedIn and Instagram.",
    },
  ],
} as const;

export const DEFAULT_PLATFORM_SETTINGS = {
  id: "default",
  organizationContactEmail: "songascholars@gmail.com",
  coordinatorsCanApproveApplications: false,
  defaultPageSize: 20,
  applicationReminderDays: 7,
  passwordMinLength: 10,
  sessionLengthDays: 30,
  lockoutAttempts: 5,
} as const;
