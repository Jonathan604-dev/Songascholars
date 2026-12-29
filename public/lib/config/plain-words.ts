import type { PermissionAction, PermissionModule, PermissionScope, RoleKey } from "@/types";

/** Everyday names for roles, rights and activity, shown to admins who are not technical. */
export const ROLE_NAMES: Record<RoleKey, string> = {
  applicant: "Student",
  participant: "Student in a course",
  mentor: "Mentor",
  coordinator: "Coordinator",
  manager: "Manager",
  content_editor: "Website editor",
  finance: "Finance officer",
  admin: "Admin",
  super_admin: "Super admin",
};

export const AREA_NAMES: Record<PermissionModule, string> = {
  programs: "Programs",
  opportunities: "Courses open to join",
  applications: "Applications",
  participants: "Students",
  training: "Classes",
  attendance: "Attendance",
  materials: "Lessons",
  assignments: "Assignments",
  assessments: "Quizzes and marks",
  certificates: "Certificates",
  events: "Events",
  content: "Website texts and news",
  media: "Photos and files",
  newsletter: "Newsletter",
  messages: "Messages from visitors",
  finance: "Money in and out",
  budgets: "Budgets",
  shop: "Shop",
  reports: "Reports",
  users: "People and accounts",
  roles: "Who can do what",
  staff: "Team",
  settings: "Settings",
  audit: "Activity history",
};

export const ACTION_NAMES: Record<PermissionAction, string> = {
  view: "See",
  create: "Add",
  edit: "Change",
  delete: "Delete",
  approve: "Approve",
  export: "Download",
  manage: "Full control",
};

export const SCOPE_NAMES: Record<PermissionScope, string> = {
  own: "Only their own",
  assigned: "Their programs",
  all: "Everything",
};

/** Where something happened, for the activity history. */
const PLACE_NAMES: Record<string, string> = {
  auth: "Signing in",
  learning: "Learning",
  courses: "Courses",
  ...AREA_NAMES,
};

/** Who did something. Admins cannot see super admins in the list of people, so say it in words. */
export const personName = (names: Map<string, string>, userId: string | undefined, viewer: RoleKey) =>
  names.get(userId ?? "") ?? (userId && viewer === "admin" ? "A super admin" : "The website");

export const placeName = (module: string) => PLACE_NAMES[module] ?? sentence(module);

const ACTIVITY: Record<string, string> = {
  account_deletion_requested: "Asked to delete their account",
  account_locked: "Account locked for a while after too many wrong passwords",
  activity_created: "Added a course type to a program",
  activity_status_updated: "Changed a course type",
  applicant_enrolled: "Put a student in a class",
  course_status_changed: "Opened, hid or closed a course",
  application_recommended: "Gave their advice on an application",
  application_submitted: "Sent an application",
  application_withdrawn: "Took back an application",
  backup_exported: "Downloaded a copy of the data",
  backup_restored: "Put back a copy of the data",
  cohort_created: "Added a class",
  course_deleted: "Deleted a course",
  course_duplicated: "Copied a course",
  course_left: "Left a course",
  deactivation_requested: "Asked to close their account",
  document_deleted: "Deleted a file",
  document_download_presigned: "Opened a file",
  document_upload_confirmed: "Added a file",
  enrollment_updated: "Changed a student's place in a class",
  media_deleted: "Deleted a photo or file",
  media_upload_confirmed: "Added a photo or file",
  mentor_created: "Added a mentor",
  password_changed: "Changed their password",
  platform_settings_updated: "Changed the settings of the website",
  program_created: "Added a program",
  progress_reminder_sent: "Sent a reminder to a student",
  reveal_minor_data: "Looked at the phone number and birthday of a student under 18",
  receipt_attached: "Added a receipt",
  refresh_token_reuse_detected: "Signed out everywhere, because an old sign-in was used again",
  role_matrix_updated: "Changed who can do what",
  settings_updated: "Changed their own settings",
  staff_program_assigned: "Put a staff member in a department",
  staff_program_unassigned: "Took a staff member out of a department",
  students_imported: "Added a list of students",
  user_created: "Added a person",
  user_updated: "Changed a person's account",
};

const DECISIONS: Record<string, string> = {
  under_review: "Started reading an application",
  information_required: "Asked an applicant for more information",
  accepted: "Accepted an application",
  waitlisted: "Put an applicant on the waiting list",
  rejected: "Did not accept an application",
};

function sentence(text: string): string {
  const words = text.replace(/[_.]/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** One line of the activity history in everyday words. */
export function activityText(log: { action: string; description: string }): string {
  if (log.action === "application_decision") {
    const status = log.description.match(/->\s*(\w+)/)?.[1] ?? "";
    return DECISIONS[status] ?? "Decided on an application";
  }
  return ACTIVITY[log.action] ?? sentence(log.action);
}
