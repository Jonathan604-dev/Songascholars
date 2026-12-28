import type { RoleKey } from "@/types";
import { siteConfig } from "./site.config";

export interface DashboardNavItem {
  label: string;
  href: string;
  icon: string;
  section?: string;
  /** Only shown once the learner has a course. */
  needsCourse?: boolean;
  children?: DashboardNavItem[];
}

export interface RoleDefinition {
  key: RoleKey;
  label: string;
  shortLabel: string;
  baseRoute: string;
  description: string;
  programScopeLabel: string;
  navItems: DashboardNavItem[];
}

export const ROLES_CONFIG: Record<RoleKey, RoleDefinition> = {
  applicant: {
    key: "applicant",
    label: "Songa Scholars Foundation",
    shortLabel: "Student",
    baseRoute: "/applicant",
    description: "Browse courses, apply, attend sessions, and complete lessons.",
    programScopeLabel: "Preparation Before Opportunity.",
    navItems: [
      // Profile and Settings are in the menu under the learner's photo.
      { label: "Dashboard", href: "/applicant", icon: "Home", section: "Learn" },
      { label: "My Courses", href: "/applicant/my-courses", icon: "BookOpen", section: "Learn", needsCourse: true },
      { label: "Browse Courses", href: "/applicant/courses", icon: "Compass", section: "Learn" },
      { label: "Learning Path", href: "/applicant/learning-path", icon: "Route", section: "Learn", needsCourse: true },
      { label: "Quizzes & Assignments", href: "/applicant/assignments", icon: "ClipboardList", section: "Learn", needsCourse: true },
      { label: "Live Classes", href: "/applicant/sessions", icon: "Calendar", section: "Learn", needsCourse: true },
      { label: "Practice", href: "/applicant/practice", icon: "MessageSquare", section: "Learn", needsCourse: true },
      { label: "Events", href: "/applicant/events", icon: "CalendarDays", section: "Learn" },
      { label: "My Applications", href: "/applicant/applications", icon: "FileText", section: "My Progress" },
      { label: "Attendance", href: "/applicant/attendance", icon: "CheckSquare", section: "My Progress", needsCourse: true },
      { label: "My Skills", href: "/applicant/skills", icon: "Target", section: "My Progress", needsCourse: true },
      { label: "Certificates", href: "/applicant/certificates", icon: "Award", section: "My Progress", needsCourse: true },
      { label: "My Documents", href: "/applicant/documents", icon: "FolderOpen", section: "My Progress" },
      { label: "Messages", href: "/applicant/messages", icon: "Mail", section: "Messages & Help" },
      { label: "Announcements", href: "/applicant/announcements", icon: "Megaphone", section: "Messages & Help" },
      { label: "Support", href: "/applicant/support", icon: "Headphones", section: "Messages & Help" },
    ],
  },
  participant: {
    key: "participant",
    label: "Participant / Beneficiary",
    shortLabel: "Participant",
    baseRoute: "/participant",
    description: "Accesses enrolled programs, sessions, and learning resources.",
    programScopeLabel: "Enrolled Cohort",
    navItems: [
      { label: "Dashboard", href: "/participant", icon: "LayoutDashboard", section: "Overview" },
      { label: "My Programs", href: "/participant/programs", icon: "GraduationCap", section: "Learning" },
      { label: "Training Schedule", href: "/participant/schedule", icon: "Calendar", section: "Learning" },
      { label: "Learning Resources", href: "/participant/resources", icon: "BookOpen", section: "Learning" },
      { label: "Assignments", href: "/participant/assignments", icon: "ClipboardList", section: "Learning" },
      { label: "My Progress", href: "/participant/progress", icon: "TrendingUp", section: "Performance" },
      { label: "Attendance", href: "/participant/attendance", icon: "CheckSquare", section: "Performance" },
      { label: "Announcements", href: "/participant/announcements", icon: "Megaphone", section: "Community" },
      { label: "Certificates", href: "/participant/certificates", icon: "Award", section: "Performance" },
      { label: "Feedback", href: "/participant/feedback", icon: "MessageSquare", section: "Community" },
      { label: "Notifications", href: "/participant/notifications", icon: "Bell", section: "Account" },
      { label: "My Profile", href: "/participant/profile", icon: "User", section: "Account" },
      { label: "Settings", href: "/participant/settings", icon: "Settings", section: "Account" },
    ],
  },
  mentor: {
    key: "mentor",
    label: "Mentor / Trainer",
    shortLabel: "Mentor",
    baseRoute: "/mentor",
    description: "Delivers training, mentorship, and participant assessments.",
    programScopeLabel: "Assigned Cohorts",
    navItems: [
      { label: "Dashboard", href: "/mentor", icon: "LayoutDashboard", section: "Overview" },
      { label: "My Programs", href: "/mentor/programs", icon: "GraduationCap", section: "Delivery" },
      { label: "My Participants", href: "/mentor/participants", icon: "Users", section: "Delivery" },
      { label: "Training Sessions", href: "/mentor/sessions", icon: "Calendar", section: "Delivery" },
      { label: "Attendance", href: "/mentor/attendance", icon: "CheckSquare", section: "Delivery" },
      { label: "Learning Materials", href: "/mentor/materials", icon: "BookOpen", section: "Curriculum" },
      { label: "Assignments", href: "/mentor/assignments", icon: "ClipboardList", section: "Curriculum" },
      { label: "Assessments", href: "/mentor/assessments", icon: "Star", section: "Curriculum" },
      { label: "Progress Reports", href: "/mentor/reports", icon: "BarChart3", section: "Insights" },
      { label: "Messages", href: "/mentor/messages", icon: "Mail", section: "Communication" },
      { label: "Questions & Reviews", href: "/mentor/questions", icon: "HelpCircle", section: "Communication" },
      { label: "Notifications", href: "/mentor/notifications", icon: "Bell", section: "Account" },
      { label: "My Profile", href: "/mentor/profile", icon: "User", section: "Account" },
      { label: "Settings", href: "/mentor/settings", icon: "Settings", section: "Account" },
    ],
  },
  coordinator: {
    key: "coordinator",
    label: "Program Coordinator",
    shortLabel: "Coordinator",
    baseRoute: "/coordinator",
    description: "Runs day-to-day operations of assigned programs.",
    programScopeLabel: "Assigned Programs",
    navItems: [
      { label: "Dashboard", href: "/coordinator", icon: "LayoutDashboard", section: "Overview" },
      {
        label: "Course Management",
        href: "/coordinator/programs",
        icon: "BookOpen",
        section: "Operations",
        children: [
          { label: "All Courses", href: "/coordinator/programs", icon: "BookOpen" },
          { label: "Create New Course", href: "/coordinator/programs?action=create", icon: "Plus" },
          { label: "Chapters & Modules", href: "/coordinator/programs?tab=curriculum", icon: "Layers" },
          { label: "Quizzes & Exams", href: "/coordinator/assessments?tab=quizzes", icon: "ClipboardCheck" },
          { label: "Assignments", href: "/coordinator/assessments?tab=assignments", icon: "FileCheck" },
          { label: "Course Enrollments", href: "/coordinator/participants", icon: "Users" },
          { label: "Certificates", href: "/coordinator/certificates", icon: "Award" },
          { label: "Course Reports", href: "/coordinator/reports", icon: "BarChart3" },
        ],
      },
      { label: "Assessments & Grading", href: "/coordinator/assessments", icon: "ClipboardCheck", section: "Operations" },
      { label: "Applications", href: "/coordinator/applications", icon: "FileCheck", section: "Operations" },
      { label: "Participants", href: "/coordinator/participants", icon: "Users", section: "Operations" },
      { label: "Learning Paths", href: "/coordinator/learning-paths", icon: "Route", section: "Operations" },
      { label: "Question Bank", href: "/coordinator/question-bank", icon: "FolderOpen", section: "Operations" },
      { label: "Starting Test", href: "/coordinator/starting-test", icon: "Compass", section: "Operations" },
      { label: "AI Practice", href: "/coordinator/ai-practice", icon: "MessageSquare", section: "Operations" },
      { label: "Falling Behind", href: "/coordinator/falling-behind", icon: "ListChecks", section: "Monitoring" },
      { label: "Training Sessions", href: "/coordinator/sessions", icon: "Calendar", section: "Operations" },
      { label: "Mentors & Trainers", href: "/coordinator/mentors", icon: "UserCheck", section: "Team" },
      { label: "Events", href: "/coordinator/events", icon: "CalendarDays", section: "Operations" },
      { label: "Attendance", href: "/coordinator/attendance", icon: "CheckSquare", section: "Monitoring" },
      { label: "Certificates", href: "/coordinator/certificates", icon: "Award", section: "Monitoring" },
      { label: "Announcements", href: "/coordinator/announcements", icon: "Megaphone", section: "Communication" },
      { label: "Messages", href: "/coordinator/messages", icon: "Mail", section: "Communication" },
      { label: "Questions & Reviews", href: "/coordinator/questions", icon: "HelpCircle", section: "Communication" },
      { label: "Program Reports", href: "/coordinator/reports", icon: "BarChart3", section: "Monitoring" },
      { label: "Notifications", href: "/coordinator/notifications", icon: "Bell", section: "Account" },
      { label: "Profile", href: "/coordinator/profile", icon: "User", section: "Account" },
      { label: "Settings", href: "/coordinator/settings", icon: "Settings", section: "Account" },
    ],
  },
  manager: {
    key: "manager",
    label: "Program Manager",
    shortLabel: "Manager",
    baseRoute: "/manager",
    description: "Supervises programs, approves applications, and reviews reports.",
    programScopeLabel: "All Assigned Programs",
    navItems: [
      { label: "Dashboard", href: "/manager", icon: "LayoutDashboard", section: "Overview" },
      { label: "My Programs", href: "/manager/programs", icon: "Layers", section: "Supervision" },
      { label: "Course Reviews", href: "/manager/course-reviews", icon: "ClipboardCheck", section: "Decisions" },
      { label: "Program Coordinators", href: "/manager/coordinators", icon: "Users", section: "Supervision" },
      { label: "Applications", href: "/manager/applications", icon: "FileCheck", section: "Decisions" },
      { label: "Participants", href: "/manager/participants", icon: "GraduationCap", section: "Supervision" },
      { label: "Activities", href: "/manager/activities", icon: "ListChecks", section: "Supervision" },
      { label: "Program Budgets", href: "/manager/budgets", icon: "Wallet", section: "Finance & Impact" },
      { label: "Performance Reports", href: "/manager/reports", icon: "BarChart3", section: "Finance & Impact" },
      { label: "Program Evaluation", href: "/manager/evaluation", icon: "Target", section: "Finance & Impact" },
      { label: "Messages", href: "/manager/messages", icon: "Mail", section: "Communication" },
      { label: "Notifications", href: "/manager/notifications", icon: "Bell", section: "Account" },
      { label: "Profile", href: "/manager/profile", icon: "User", section: "Account" },
      { label: "Settings", href: "/manager/settings", icon: "Settings", section: "Account" },
    ],
  },
  content_editor: {
    key: "content_editor",
    label: "Content Editor",
    shortLabel: "Content Editor",
    baseRoute: "/content",
    description: "Manages public website content, stories, events, and newsletter.",
    programScopeLabel: "Communications",
    navItems: [
      { label: "Dashboard", href: "/content", icon: "LayoutDashboard", section: "Overview" },
      { label: "Website Pages", href: "/content/pages", icon: "Globe", section: "Website" },
      { label: "Homepage Banners", href: "/content/banners", icon: "Image", section: "Website" },
      { label: "Program Content", href: "/content/programs", icon: "Layers", section: "Website" },
      { label: "News & Articles", href: "/content/articles", icon: "Newspaper", section: "Publishing" },
      { label: "Events", href: "/content/events", icon: "CalendarDays", section: "Publishing" },
      { label: "Opportunities", href: "/content/opportunities", icon: "Briefcase", section: "Publishing" },
      { label: "Testimonials", href: "/content/testimonials", icon: "Quote", section: "Publishing" },
      { label: "Media Library", href: "/content/media", icon: "Images", section: "Assets" },
      { label: "Newsletter", href: "/content/newsletter", icon: "Send", section: "Outreach" },
      { label: "Contact Messages", href: "/content/messages", icon: "Inbox", section: "Outreach" },
      { label: "Notifications", href: "/content/notifications", icon: "Bell", section: "Account" },
      { label: "Profile", href: "/content/profile", icon: "User", section: "Account" },
      { label: "Settings", href: "/content/settings", icon: "Settings", section: "Account" },
    ],
  },
  finance: {
    key: "finance",
    label: "Finance Officer",
    shortLabel: "Finance",
    baseRoute: "/finance",
    description: "Manages financial records, budgets, and scrunchies business tracking.",
    programScopeLabel: "Finance & Sustainability",
    navItems: [
      { label: "Dashboard", href: "/finance", icon: "LayoutDashboard", section: "Overview" },
      { label: "Financial Overview", href: "/finance/overview", icon: "PieChart", section: "Ledger" },
      { label: "Income", href: "/finance/income", icon: "ArrowDownCircle", section: "Ledger" },
      { label: "Expenses", href: "/finance/expenses", icon: "ArrowUpCircle", section: "Ledger" },
      { label: "Transactions", href: "/finance/transactions", icon: "Receipt", section: "Ledger" },
      { label: "Program Budgets", href: "/finance/budgets", icon: "Wallet", section: "Planning" },
      { label: "Business Activities", href: "/finance/business", icon: "ShoppingBag", section: "Sustainability" },
      { label: "Financial Reports", href: "/finance/reports", icon: "BarChart3", section: "Reporting" },
      { label: "Documents", href: "/finance/documents", icon: "FolderOpen", section: "Reporting" },
      { label: "Notifications", href: "/finance/notifications", icon: "Bell", section: "Account" },
      { label: "Profile", href: "/finance/profile", icon: "User", section: "Account" },
      { label: "Settings", href: "/finance/settings", icon: "Settings", section: "Account" },
    ],
  },
  admin: {
    key: "admin",
    label: "Administrator",
    shortLabel: "Admin",
    baseRoute: "/admin",
    description: "Manages platform operations, users, programs, and reports.",
    programScopeLabel: "Organization Operations",
    navItems: [
      { label: "Dashboard", href: "/admin", icon: "LayoutDashboard", section: "Overview" },
      { label: "User Management", href: "/admin/users", icon: "Users", section: "Access" },
      { label: "Role Management", href: "/admin/roles", icon: "Shield", section: "Access" },
      { label: "Staff Management", href: "/admin/staff", icon: "UserCog", section: "Access" },
      { label: "Courses", href: "/admin/courses", icon: "BookOpen", section: "Learning" },
      { label: "Quizzes & Marking", href: "/admin/assessments", icon: "ClipboardCheck", section: "Learning" },
      { label: "Certificates", href: "/admin/certificates", icon: "Award", section: "Learning" },
      { label: "Learning Reports", href: "/admin/learning-reports", icon: "BarChart3", section: "Learning" },
      { label: "Falling Behind", href: "/admin/falling-behind", icon: "ListChecks", section: "Learning" },
      { label: "Learning Paths", href: "/admin/learning-paths", icon: "Route", section: "Learning" },
      { label: "Question Bank", href: "/admin/question-bank", icon: "FolderOpen", section: "Learning" },
      { label: "Starting Test", href: "/admin/starting-test", icon: "Compass", section: "Learning" },
      { label: "Program Management", href: "/admin/programs", icon: "Layers", section: "Programs" },
      { label: "Course Reviews", href: "/admin/course-reviews", icon: "ClipboardCheck", section: "Programs" },
      { label: "Applications", href: "/admin/applications", icon: "FileCheck", section: "Programs" },
      { label: "Participants", href: "/admin/participants", icon: "GraduationCap", section: "Programs" },
      { label: "Add Students", href: "/admin/add-students", icon: "Plus", section: "Programs" },
      { label: "Events", href: "/admin/events", icon: "CalendarDays", section: "Public" },
      { label: "Opportunities", href: "/admin/opportunities", icon: "Briefcase", section: "Public" },
      { label: "Website Content", href: "/admin/content", icon: "Globe", section: "Public" },
      { label: "Help & Contact", href: "/admin/messages", icon: "Inbox", section: "Communication" },
      { label: "Messages", href: "/admin/chats", icon: "Mail", section: "Communication" },
      { label: "Announcements", href: "/admin/announcements", icon: "Megaphone", section: "Communication" },
      { label: "Questions & Reviews", href: "/admin/questions", icon: "HelpCircle", section: "Communication" },
      { label: "Reports", href: "/admin/reports", icon: "BarChart3", section: "Oversight" },
      { label: "System Activity", href: "/admin/activity", icon: "Activity", section: "Oversight" },
      { label: "Notifications", href: "/admin/notifications", icon: "Bell", section: "Account" },
      { label: "Profile", href: "/admin/profile", icon: "User", section: "Account" },
      { label: "Settings", href: "/admin/settings", icon: "Settings", section: "Account" },
    ],
  },
  super_admin: {
    key: "super_admin",
    label: "Super Administrator",
    shortLabel: "Super Admin",
    baseRoute: "/super-admin",
    description: "Full platform governance, permissions, settings, and audit logs.",
    programScopeLabel: "Full System Scope",
    navItems: [
      { label: "Overview", href: "/super-admin", icon: "LayoutDashboard", section: "Executive" },
      { label: "All Users", href: "/super-admin/users", icon: "Users", section: "Governance" },
      { label: "Roles & Permissions", href: "/super-admin/roles", icon: "ShieldAlert", section: "Governance" },
      { label: "Organization Management", href: "/super-admin/organization", icon: "Building2", section: "Governance" },
      { label: "Courses", href: "/super-admin/courses", icon: "BookOpen", section: "Learning" },
      { label: "Quizzes & Marking", href: "/super-admin/assessments", icon: "ClipboardCheck", section: "Learning" },
      { label: "Certificates", href: "/super-admin/certificates", icon: "Award", section: "Learning" },
      { label: "Learning Reports", href: "/super-admin/learning-reports", icon: "BarChart3", section: "Learning" },
      { label: "Falling Behind", href: "/super-admin/falling-behind", icon: "ListChecks", section: "Learning" },
      { label: "Learning Paths", href: "/super-admin/learning-paths", icon: "Route", section: "Learning" },
      { label: "Question Bank", href: "/super-admin/question-bank", icon: "FolderOpen", section: "Learning" },
      { label: "Starting Test", href: "/super-admin/starting-test", icon: "Compass", section: "Learning" },
      { label: "Programs", href: "/super-admin/programs", icon: "Layers", section: "Operations" },
      { label: "Course Reviews", href: "/super-admin/course-reviews", icon: "ClipboardCheck", section: "Operations" },
      { label: "Applications", href: "/super-admin/applications", icon: "FileCheck", section: "Operations" },
      { label: "Participants", href: "/super-admin/participants", icon: "GraduationCap", section: "Operations" },
      { label: "Add Students", href: "/super-admin/add-students", icon: "Plus", section: "Operations" },
      { label: "Staff & Teams", href: "/super-admin/staff", icon: "UserCog", section: "Operations" },
      { label: "Help & Contact", href: "/super-admin/messages", icon: "Inbox", section: "Communication" },
      { label: "Messages", href: "/super-admin/chats", icon: "Mail", section: "Communication" },
      { label: "Announcements", href: "/super-admin/announcements", icon: "Megaphone", section: "Communication" },
      { label: "Questions & Reviews", href: "/super-admin/questions", icon: "HelpCircle", section: "Communication" },
      { label: "Financial Overview", href: "/super-admin/finance", icon: "Wallet", section: "Oversight" },
      { label: "Reports & Analytics", href: "/super-admin/reports", icon: "BarChart3", section: "Oversight" },
      { label: "Website Management", href: "/super-admin/website", icon: "Globe", section: "Oversight" },
      { label: "Audit Logs", href: "/super-admin/audit", icon: "ScrollText", section: "Security & Data" },
      { label: "System Settings", href: "/super-admin/settings", icon: "Sliders", section: "Security & Data" },
      { label: "Backup & Data Management", href: "/super-admin/backup", icon: "Database", section: "Security & Data" },
      { label: "Notifications", href: "/super-admin/notifications", icon: "Bell", section: "Account" },
      { label: "Profile", href: "/super-admin/profile", icon: "User", section: "Account" },
    ],
  },
};

export function getRoleDefinition(role: RoleKey): RoleDefinition {
  return ROLES_CONFIG[role];
}

/** Same rule the server enforces: everyone else submits courses for review. */
export function canPublishCourses(role: RoleKey | undefined): boolean {
  return role === "manager" || role === "admin" || role === "super_admin";
}

export function getCoordinatorPortalBaseRoute(
  user?: { email?: string; assignedProgramIds?: string[] } | null,
  programs?: { id: string; slug: string }[]
): "/girls-initiative" | "/leadership-academy" | "/coordinator" {
  const assignedIds = user?.assignedProgramIds ?? [];
  if (assignedIds.length > 0 && programs && programs.length > 0) {
    const matched = programs.find((p) => assignedIds.includes(p.id));
    if (matched?.slug === "girls-initiative") return "/girls-initiative";
    if (matched?.slug === "leadership-academy") return "/leadership-academy";
  }
  const email = (user?.email ?? "").toLowerCase();
  if (email.includes("girls")) return "/girls-initiative";
  if (email.includes("leadership")) return "/leadership-academy";
  return "/coordinator";
}

export function getDashboardBaseRoute(
  role: RoleKey,
  user?: { email?: string; assignedProgramIds?: string[] } | null,
  programs?: { id: string; slug: string }[]
): string {
  if (role === "coordinator") {
    return getCoordinatorPortalBaseRoute(user, programs);
  }
  // Live: enrolled participants learn in the student e-learning portal (/applicant),
  // which reads their real enrollments; the separate participant portal is demo-only.
  if (role === "participant" && !siteConfig.demoMode) {
    return ROLES_CONFIG.applicant.baseRoute;
  }
  return ROLES_CONFIG[role].baseRoute;
}
