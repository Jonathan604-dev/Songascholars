import { subDays, subYears } from "date-fns";
import type { RoleKey, User } from "@/types";

/**
 * Shared demo password in memory only.
 * NEVER persist this password or any plaintext password to localStorage.
 */
export const DEMO_PASSWORD = String.fromCharCode(
  83, 111, 110, 103, 97, 68, 101, 109, 111, 33, 50, 48, 50, 55
);

export interface DemoAccountInfo {
  userId: string;
  role: RoleKey;
  email: string;
  displayName: string;
  assignment: string;
}

export const DEMO_ACCOUNTS_LIST: DemoAccountInfo[] = [
  {
    userId: "usr_demo_applicant",
    role: "applicant",
    email: "applicant@demo.songa.test",
    displayName: "Aline Uwase",
    assignment: "2 applications",
  },
  {
    userId: "usr_demo_participant",
    role: "participant",
    email: "participant@demo.songa.test",
    displayName: "Eric Mugisha",
    assignment: "Enrolled in Leadership Academy Bootcamp cohort",
  },
  {
    userId: "usr_demo_techsister",
    role: "participant",
    email: "techsister@demo.songa.test",
    displayName: "Diane Ingabire",
    assignment: "Enrolled in Tech Sisters cohort",
  },
  {
    userId: "usr_demo_mentor",
    role: "mentor",
    email: "mentor@demo.songa.test",
    displayName: "Jean Habimana",
    assignment: "Trainer for Bootcamp and Career Compass",
  },
  {
    userId: "usr_demo_coordinator",
    role: "coordinator",
    email: "coordinator@demo.songa.test",
    displayName: "Claudine Mukamana",
    assignment: "Coordinates Leadership Academy",
  },
  {
    userId: "usr_demo_manager",
    role: "manager",
    email: "manager@demo.songa.test",
    displayName: "Patrick Niyonzima",
    assignment: "Manages both programs",
  },
  {
    userId: "usr_demo_content",
    role: "content_editor",
    email: "content@demo.songa.test",
    displayName: "Grace Uwimana",
    assignment: "Communications",
  },
  {
    userId: "usr_demo_finance",
    role: "finance",
    email: "finance@demo.songa.test",
    displayName: "Samuel Kayitare",
    assignment: "Finance",
  },
  {
    userId: "usr_demo_admin",
    role: "admin",
    email: "admin@demo.songa.test",
    displayName: "Olivier Nshimiyimana",
    assignment: "Platform admin",
  },
  {
    userId: "usr_demo_superadmin",
    role: "super_admin",
    email: "superadmin@demo.songa.test",
    displayName: "Demo Super Admin",
    assignment: "All access",
  },
];

const FIRST_NAMES_F = [
  "Aline", "Diane", "Grace", "Claudine", "Sandrine", "Chantal", "Nadine",
  "Josiane", "Vestine", "Clarisse", "Belyse", "Mireille", "Solange", "Yvette",
  "Carine", "Aurore", "Divine", "Ange", "Keza", "Teta",
];

const FIRST_NAMES_M = [
  "Eric", "Jean", "Patrick", "Samuel", "Olivier", "Emmanuel", "Fabrice",
  "Kevin", "Cedric", "Yves", "Thierry", "Innocent", "Pacifique", "Boris",
  "Claude", "Gael", "Christian", "David", "Daniel", "Prince",
];

const LAST_NAMES = [
  "Uwase", "Mugisha", "Ingabire", "Habimana", "Mukamana", "Niyonzima",
  "Uwimana", "Kayitare", "Nshimiyimana", "Hakizimana", "Nsengimana",
  "Bizimana", "Twagirayezu", "Iradukunda", "Nkurunziza", "Mutoni",
  "Kamanzi", "Rukundo", "Mutesi", "Ndayisaba", "Nsabimana", "Manzi",
  "Gatera", "Munyaneza", "Uwizeye", "Kagame", "Ndikumana", "Gasana",
  "Nyirahabimana", "Mukeshimana",
];

export function createSeedUsers(now: Date = new Date()): User[] {
  const isoDob = (age: number) =>
    subYears(now, age).toISOString().slice(0, 10);

  const primaryUsers: User[] = [
    {
      id: "usr_demo_applicant",
      firstName: "Aline",
      lastName: "Uwase",
      email: "applicant@demo.songa.test",
      phone: "+250788100001",
      country: "Rwanda",
      dateOfBirth: isoDob(20),
      role: "applicant",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 45).toISOString(),
      lastLoginAt: subDays(now, 1).toISOString(),
      educationLevel: "University",
      schoolOrInstitution: "University of Rwanda",
    },
    {
      id: "usr_demo_participant",
      firstName: "Eric",
      lastName: "Mugisha",
      email: "participant@demo.songa.test",
      phone: "+250788100002",
      country: "Rwanda",
      dateOfBirth: isoDob(22),
      role: "participant",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 90).toISOString(),
      lastLoginAt: subDays(now, 1).toISOString(),
      educationLevel: "University",
      schoolOrInstitution: "Kigali Independent University",
    },
    {
      id: "usr_demo_techsister",
      firstName: "Diane",
      lastName: "Ingabire",
      email: "techsister@demo.songa.test",
      phone: "+250788100003",
      country: "Rwanda",
      dateOfBirth: isoDob(19),
      role: "participant",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 85).toISOString(),
      lastLoginAt: subDays(now, 2).toISOString(),
      educationLevel: "TVET",
      schoolOrInstitution: "IPRC Kigali",
    },
    {
      id: "usr_demo_mentor",
      firstName: "Jean",
      lastName: "Habimana",
      email: "mentor@demo.songa.test",
      phone: "+250788100004",
      country: "Rwanda",
      dateOfBirth: isoDob(31),
      role: "mentor",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 180).toISOString(),
      lastLoginAt: subDays(now, 1).toISOString(),
      assignedProgramIds: ["prg_leadership_academy"],
      bio: "Leadership coach and Career Compass facilitator in Kigali.",
    },
    {
      id: "usr_demo_coordinator",
      firstName: "Claudine",
      lastName: "Mukamana",
      email: "coordinator@demo.songa.test",
      phone: "+250788100005",
      country: "Rwanda",
      dateOfBirth: isoDob(29),
      role: "coordinator",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 210).toISOString(),
      lastLoginAt: subDays(now, 1).toISOString(),
      assignedProgramIds: ["prg_leadership_academy"],
    },
    {
      id: "usr_demo_manager",
      firstName: "Patrick",
      lastName: "Niyonzima",
      email: "manager@demo.songa.test",
      phone: "+250788100006",
      country: "Rwanda",
      dateOfBirth: isoDob(34),
      role: "manager",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 260).toISOString(),
      lastLoginAt: subDays(now, 1).toISOString(),
      assignedProgramIds: ["prg_leadership_academy", "prg_girls_initiative"],
    },
    {
      id: "usr_demo_content",
      firstName: "Grace",
      lastName: "Uwimana",
      email: "content@demo.songa.test",
      phone: "+250788100007",
      country: "Rwanda",
      dateOfBirth: isoDob(27),
      role: "content_editor",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 190).toISOString(),
      lastLoginAt: subDays(now, 2).toISOString(),
    },
    {
      id: "usr_demo_finance",
      firstName: "Samuel",
      lastName: "Kayitare",
      email: "finance@demo.songa.test",
      phone: "+250788100008",
      country: "Rwanda",
      dateOfBirth: isoDob(33),
      role: "finance",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 220).toISOString(),
      lastLoginAt: subDays(now, 2).toISOString(),
    },
    {
      id: "usr_demo_admin",
      firstName: "Olivier",
      lastName: "Nshimiyimana",
      email: "admin@demo.songa.test",
      phone: "+250788100009",
      country: "Rwanda",
      dateOfBirth: isoDob(35),
      role: "admin",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 300).toISOString(),
      lastLoginAt: subDays(now, 1).toISOString(),
    },
    {
      id: "usr_demo_superadmin",
      firstName: "Demo",
      lastName: "Super Admin",
      email: "superadmin@demo.songa.test",
      phone: "+250788100010",
      country: "Rwanda",
      dateOfBirth: isoDob(35),
      role: "super_admin",
      status: "active",
      isDemo: true,
      createdAt: subDays(now, 365).toISOString(),
      lastLoginAt: subDays(now, 1).toISOString(),
    },
  ];

  // Generate 50 more fictional users to reach 60 total users
  const generatedUsers: User[] = [];
  for (let i = 1; i <= 50; i++) {
    const isFemale = i % 2 === 1;
    const firstName = isFemale
      ? FIRST_NAMES_F[i % FIRST_NAMES_F.length]
      : FIRST_NAMES_M[i % FIRST_NAMES_M.length];
    const lastName = LAST_NAMES[(i * 3) % LAST_NAMES.length];

    let role: RoleKey = "applicant";
    if (i <= 18) role = "applicant";
    else if (i <= 42) role = "participant";
    else if (i <= 47) role = "mentor";
    else if (i === 48) role = "coordinator";
    else if (i === 49) role = "content_editor";
    else role = "applicant";

    // Include several minors aged 15-17 among applicants and participants
    const age =
      i % 6 === 0
        ? 16
        : i % 9 === 0
          ? 17
          : 18 + (i % 15);
    const isMinor = age < 18;

    const status: User["status"] =
      i === 17 ? "pending_verification" : i === 18 ? "deactivated" : "active";

    generatedUsers.push({
      id: `usr_sample_${String(i).padStart(3, "0")}`,
      firstName,
      lastName,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${i}@demo.songa.test`,
      phone: `+25078${String(1000000 + i * 137).slice(0, 7)}`,
      country: i % 11 === 0 ? "Uganda" : i % 13 === 0 ? "Kenya" : "Rwanda",
      dateOfBirth: isoDob(age),
      role,
      status,
      isDemo: true,
      createdAt: subDays(now, 10 + i * 3).toISOString(),
      lastLoginAt:
        status === "active" ? subDays(now, (i % 14) + 1).toISOString() : undefined,
      guardian: isMinor
        ? {
            guardianName: `Parent of ${firstName} ${lastName}`,
            relationship: i % 2 === 0 ? "Mother" : "Father",
            guardianPhone: `+2507889${String(10000 + i * 41).slice(0, 5)}`,
            consentGiven: i !== 12, // Leave 1 minor missing consent to test indicators
            consentDate: i !== 12 ? subDays(now, 15).toISOString() : undefined,
          }
        : undefined,
      assignedProgramIds:
        role === "mentor"
          ? i % 2 === 0
            ? ["prg_girls_initiative"]
            : ["prg_leadership_academy"]
          : role === "coordinator"
            ? ["prg_girls_initiative"]
            : undefined,
      educationLevel:
        age <= 18 ? "Secondary" : i % 3 === 0 ? "TVET" : "University",
      schoolOrInstitution:
        age <= 18 ? "Lycee de Kigali" : "University of Rwanda",
    });
  }

  return [...primaryUsers, ...generatedUsers];
}
