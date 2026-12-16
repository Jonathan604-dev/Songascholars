import { brandConfig } from "@/lib/config/brand.config";
import { ROLES_CONFIG, getDashboardBaseRoute } from "@/lib/config/roles.config";
import { siteConfig } from "@/lib/config/site.config";
import type { DemoDatabase } from "@/lib/types/live-database";
import {
  contentService,
  opportunitiesService,
} from "@/lib/services";
import { formatRwf } from "@/lib/utils/formatters";
import type { AuthSession, ContactMessage, RoleKey, User } from "@/types";
import type { AgentResponse } from "./types";

export interface AgentContext {
  db: DemoDatabase;
  session: AuthSession | null;
  activeUser: User | null;
  pathname: string;
}

export const STARTER_PROMPTS: string[] = [
  "What programs does Songa offer?",
  "Show open opportunities",
  "Upcoming events in Kigali",
  "Can a 16-year-old apply?",
  "Take me to the Scrunchies Shop",
  "Subscribe me to the newsletter",
];

interface RouteShortcut {
  href: string;
  label: string;
  keywords: string[];
}

const PUBLIC_ROUTE_SHORTCUTS: RouteShortcut[] = [
  { href: "/", label: "Home", keywords: ["home", "homepage", "home screen", "landing", "start page"] },
  { href: "/about", label: "About Us", keywords: ["about", "about us", "who we are", "mission", "vision", "values", "philosophy"] },
  { href: "/programs", label: "Our Programs", keywords: ["programs", "our programs", "all programs"] },
  {
    href: "/programs/leadership-academy",
    label: "Songa Leadership Academy",
    keywords: ["leadership academy", "bootcamp", "career compass", "public speaking", "career readiness"],
  },
  {
    href: "/programs/girls-initiative",
    label: "Songa Girls Initiative",
    keywords: ["girls initiative", "tech sisters", "girls program", "young women"],
  },
  { href: "/opportunities", label: "Opportunities", keywords: ["opportunities", "openings", "apply", "applications", "cohorts"] },
  { href: "/events", label: "Events", keywords: ["events", "workshops", "info session", "calendar", "rsvp"] },
  { href: "/news", label: "News & Stories", keywords: ["news", "stories", "articles", "blog", "updates"] },
  { href: "/shop", label: "Girls' Scrunchies Shop", keywords: ["shop", "scrunchie", "scrunchies", "store", "buy", "merch", "products"] },
  { href: "/get-involved", label: "Get Involved", keywords: ["get involved", "volunteer", "partner", "partnership", "donate", "support us", "mentor"] },
  { href: "/contact", label: "Contact Us", keywords: ["contact", "contact us", "reach out", "message", "email"] },
  { href: "/faq", label: "FAQ", keywords: ["faq", "frequently asked", "questions"] },
  { href: "/safeguarding", label: "Safeguarding Statement", keywords: ["safeguarding", "child safety", "minor policy", "protection"] },
  { href: "/privacy", label: "Privacy Notice", keywords: ["privacy", "privacy notice", "data protection"] },
  { href: "/terms", label: "Terms of Use", keywords: ["terms", "terms of use", "conditions"] },
  { href: "/accessibility", label: "Accessibility Statement", keywords: ["accessibility", "wcag", "screen reader"] },
  { href: "/login", label: "Sign In", keywords: ["login", "log in", "sign in", "signin"] },
  { href: "/register", label: "Create Account", keywords: ["register", "sign up", "signup", "create account"] },
  { href: "/forgot-password", label: "Reset Password", keywords: ["forgot password", "reset password", "password recovery"] },
];

const ROLE_ALIASES: { role: RoleKey; keywords: string[] }[] = [
  { role: "super_admin", keywords: ["super admin", "super administrator", "super-admin"] },
  { role: "content_editor", keywords: ["content editor", "cms", "content portal"] },
  { role: "coordinator", keywords: ["coordinator", "program coordinator"] },
  { role: "manager", keywords: ["manager", "program manager"] },
  { role: "finance", keywords: ["finance", "finance officer", "budget", "ledger"] },
  { role: "mentor", keywords: ["mentor portal", "trainer portal", "mentor dashboard"] },
  { role: "participant", keywords: ["participant", "beneficiary", "enrolled student", "scholar portal"] },
  { role: "applicant", keywords: ["applicant", "my applications"] },
  { role: "admin", keywords: ["admin portal", "administrator", "admin dashboard"] },
];

const GREETING_PATTERN =
  /^(hi|hello|hey|muraho|good morning|good afternoon|good evening|greetings|salut|bonjour|yo|howdy)\b[!.,?\s]*$/i;

const THANKS_PATTERN =
  /^(thanks|thank you|murakoze|thx|appreciate it|cheers|awesome|great|ok|okay|got it|bye|goodbye)\b[!.,?\s]*$/i;

const HELP_PATTERN =
  /\b(help|what can you do|who are you|what are you|how do you work|capabilities|commands|menu|guide me|assist me)\b/i;

const NAVIGATION_VERB_PATTERN =
  /(?:^(?:please\s+)?open\b|\b(?:go to|take me to|navigate to|bring me to|redirect me to|visit|jump to|head to)\b|\bopen\s+(?:the|my)\s+(?:page|portal|dashboard|shop|events|programs|opportunities|about|contact|faq|login|register)\b)/i;

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

// Keywords strongly anchoring a prompt inside Songa Scholars Foundation or this web platform
const SONGA_DOMAIN_KEYWORDS = [
  "songa",
  "scholar",
  "scholars",
  "foundation",
  "kigali",
  "rwanda",
  "preparation before opportunity",
  "leadership academy",
  "bootcamp",
  "career compass",
  "public speaking",
  "career readiness",
  "girls initiative",
  "tech sisters",
  "scrunchie",
  "scrunchies",
  "program",
  "programs",
  "cohort",
  "cohorts",
  "opportunity",
  "opportunities",
  "apply",
  "application",
  "applications",
  "eligible",
  "eligibility",
  "age",
  "years old",
  "year old",
  "minor",
  "under 18",
  "guardian",
  "parent",
  "consent",
  "safeguarding",
  "event",
  "events",
  "workshop",
  "info session",
  "rsvp",
  "register",
  "registration",
  "news",
  "story",
  "stories",
  "article",
  "articles",
  "shop",
  "store",
  "buy",
  "order",
  "price",
  "rwf",
  "volunteer",
  "volunteering",
  "mentor",
  "mentorship",
  "mentoring",
  "partner",
  "partnership",
  "school",
  "secondary school",
  "host",
  "get involved",
  "donate",
  "donation",
  "sustainability",
  "fee",
  "fees",
  "cost",
  "free",
  "pay",
  "payment",
  "mission",
  "vision",
  "philosophy",
  "core value",
  "core values",
  "values",
  "approach",
  "six gaps",
  "gaps",
  "who we serve",
  "what we do",
  "why we exist",
  "about",
  "contact",
  "email",
  "location",
  "where are you",
  "based",
  "linkedin",
  "instagram",
  "social",
  "newsletter",
  "subscribe",
  "notify me",
  "waitlist",
  "2027",
  "faq",
  "privacy",
  "terms",
  "accessibility",
  "portal",
  "portals",
  "dashboard",
  "role",
  "roles",
  "applicant",
  "participant",
  "coordinator",
  "manager",
  "content editor",
  "finance",
  "admin",
  "super admin",
  "login",
  "log in",
  "sign in",
  "sign up",
  "account",
  "password",
  "profile",
  "notification",
  "notifications",
  "certificate",
  "certificates",
  "attendance",
  "assignment",
  "assignments",
  "schedule",
  "training",
  "demo",
  "website",
  "platform",
  "system",
  "page",
  "navigate",
  "take me",
  "home",
  "homepage",
  "testimonial",
  "testimonials",
  "feedback",
  "support",
];

// Explicit out-of-scope topics that should never leak through weak matches
const EXPLICIT_OFF_TOPIC_PATTERN =
  /\b(weather|forecast|temperature|recipe|cook|pasta|pizza|bitcoin|crypto|ethereum|stock price|nba|nfl|premier league|world cup|football score|movie|netflix|horoscope|astrology|joke|riddle|poem about|write a python|write javascript|solve this equation|capital of france|president of|politics|election|celebrity|taylor swift|chatgpt|openai)\b/i;

function normalize(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, " ");
}

function matchesAny(text: string, terms: string[]): boolean {
  return terms.some((term) => {
    if (term.includes(" ")) {
      return text.includes(term);
    }
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(text);
  });
}

function extractAge(text: string): number | null {
  const patterns = [
    /\b(?:i am|i'm|im|aged?|age is)\s+(\d{1,2})\b/i,
    /\b(\d{1,2})\s*(?:-|\s)?(?:years?\s*old|yrs?\s*old|yo)\b/i,
    /\bcan\s+(?:a|an)\s+(\d{1,2})\s*(?:-|\s)?(?:year|yr)/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) {
      const parsed = Number.parseInt(m[1], 10);
      if (!Number.isNaN(parsed) && parsed >= 5 && parsed <= 99) {
        return parsed;
      }
    }
  }
  return null;
}

function findMatchingOpportunity(text: string, db: DemoDatabase) {
  const nonDraft = db.opportunities.filter((o) => o.status !== "draft");
  return nonDraft.find((o) => {
    const titleLower = o.title.toLowerCase();
    const slugWords = o.slug.replace(/-/g, " ");
    return (
      text.includes(titleLower) ||
      text.includes(slugWords) ||
      (o.activityId === "act_public_speaking_2027" && text.includes("public speaking")) ||
      (o.activityId === "act_career_readiness_2027" && text.includes("career readiness")) ||
      (o.activityId === "act_tech_sisters" && text.includes("tech sisters")) ||
      (o.activityId === "act_bootcamp" && text.includes("bootcamp")) ||
      (o.activityId === "act_career_compass" && text.includes("career compass"))
    );
  });
}

function findMatchingEvent(text: string, db: DemoDatabase) {
  const upcoming = db.events.filter((e) => e.status === "upcoming");
  return upcoming.find((e) => {
    const titleLower = e.title.toLowerCase();
    return (
      text.includes(titleLower) ||
      (e.id === "evt_001" && (text.includes("info session") || text.includes("leadership"))) ||
      (e.id === "evt_002" && text.includes("tech sisters")) ||
      (e.id === "evt_003" && text.includes("career compass")) ||
      (e.id === "evt_004" && text.includes("community forum")) ||
      (e.id === "evt_005" && text.includes("mentor orientation")) ||
      (e.id === "evt_006" && text.includes("scrunchies"))
    );
  });
}

function findMatchingRole(text: string): RoleKey | null {
  for (const entry of ROLE_ALIASES) {
    if (matchesAny(text, entry.keywords)) {
      return entry.role;
    }
  }
  return null;
}

export function isQueryInSongaScope(rawQuery: string, db: DemoDatabase): boolean {
  const q = normalize(rawQuery);
  if (!q) return true;

  if (GREETING_PATTERN.test(q) || THANKS_PATTERN.test(q) || HELP_PATTERN.test(q)) {
    return true;
  }

  // Block obvious off-topic requests unless explicitly tied to Songa
  if (EXPLICIT_OFF_TOPIC_PATTERN.test(q) && !q.includes("songa") && !q.includes("tech sisters")) {
    return false;
  }

  if (matchesAny(q, SONGA_DOMAIN_KEYWORDS)) {
    return true;
  }

  // Check dynamic entity titles (programs, activities, opportunities, events, published articles, products, FAQ)
  const dynamicTitles = [
    ...db.programs.map((p) => p.name.toLowerCase()),
    ...db.activities.map((a) => a.name.toLowerCase()),
    ...db.opportunities.filter((o) => o.status !== "draft").map((o) => o.title.toLowerCase()),
    ...db.events.map((e) => e.title.toLowerCase()),
    ...db.articles.filter((a) => a.status === "published").map((a) => a.title.toLowerCase()),
    ...db.products.map((p) => p.name.toLowerCase()),
  ];

  if (dynamicTitles.some((title) => title.includes(q) || (q.length >= 5 && q.includes(title)))) {
    return true;
  }

  // Check FAQ overlap
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
  if (tokens.length > 0) {
    const faqHit = db.publicContent.faq.some((item) => {
      const hay = `${item.question} ${item.answer}`.toLowerCase();
      const matchedCount = tokens.filter((t) => hay.includes(t)).length;
      return matchedCount >= 2;
    });
    if (faqHit) return true;
  }

  return false;
}

function buildOutOfScopeResponse(): AgentResponse {
  return {
    outOfScope: true,
    text:
      `I am the ${brandConfig.organizationName} Assistant. I only answer questions and perform actions related to ${brandConfig.organizationName} and this platform — such as our programs, opportunities, events, Girls' Scrunchies Shop, volunteering, safeguarding, and user portals.\n\nTry asking one of the Songa topics below, or tell me where you would like to navigate.`,
    executions: [
      {
        tool: "guardrail_block",
        status: "blocked",
        summary: "Scope guard: restricted to Songa Scholars Foundation & platform",
      },
    ],
    links: [
      { label: "Our Programs", href: "/programs" },
      { label: "Open Opportunities", href: "/opportunities" },
      { label: "FAQ", href: "/faq" },
    ],
    followUps: [
      "What programs does Songa offer?",
      "Show open opportunities",
      "How can I get involved?",
    ],
  };
}

export async function processSongaAgentQuery(
  rawQuery: string,
  context: AgentContext
): Promise<AgentResponse> {
  const { db, session, activeUser, pathname } = context;
  const q = normalize(rawQuery);

  if (!q) {
    return {
      text: "Ask me anything about Songa Scholars Foundation, or tell me an action to take (like opening a page, checking eligibility, subscribing to the newsletter, or registering for an event).",
      followUps: STARTER_PROMPTS.slice(0, 3),
    };
  }

  // 1. Greeting / Thanks / Help
  if (GREETING_PATTERN.test(q)) {
    const userGreeting = activeUser
      ? `Welcome back, ${activeUser.firstName}! You are currently signed in as **${ROLES_CONFIG[activeUser.role].label}**.`
      : `Welcome to **${brandConfig.organizationName}** (*${brandConfig.philosophy}*).`;
    return {
      text: `${userGreeting}\n\nI know everything about Songa and this platform. I can answer questions, check your eligibility, navigate you to any page, subscribe you to the newsletter, register you for events, or send an enquiry directly.`,
      links: activeUser
        ? [
            {
              label: `Open ${ROLES_CONFIG[activeUser.role].shortLabel} Dashboard`,
              href: getDashboardBaseRoute(activeUser.role),
            },
            { label: "Open Opportunities", href: "/opportunities" },
            { label: "Our Programs", href: "/programs" },
          ]
        : [
            { label: "Explore Programs", href: "/programs" },
            { label: "Open Opportunities", href: "/opportunities" },
            { label: "Upcoming Events", href: "/events" },
          ],
      followUps: [
        "What programs does Songa offer?",
        "Show open opportunities",
        "Take me to the Scrunchies Shop",
      ],
    };
  }

  if (THANKS_PATTERN.test(q)) {
    return {
      text: `You're welcome! Let me know anytime if you need help with ${brandConfig.organizationName}, want to navigate somewhere, or want to complete an action on the platform.`,
      followUps: ["Show open opportunities", "Upcoming events", "Contact Songa"],
    };
  }

  if (HELP_PATTERN.test(q) && !q.includes("password") && !q.includes("apply")) {
    return {
      text:
        `Here is what I can do for you inside **${brandConfig.organizationName}**:\n\n` +
        `• **Answer everything about Songa** — mission, vision, philosophy, values, programs, 2027 planned courses, fees, safeguarding, FAQ, and all 9 platform portals.\n` +
        `• **Navigate automatically** — say *"Take me to Opportunities"*, *"Open Tech Sisters"*, *"Go to Shop"*, or *"Open my dashboard"*.\n` +
        `• **Take actions right here** — subscribe to the newsletter, register for an upcoming event, join the 2027 Notify Me list, send a contact/school-visit/scrunchies enquiry, or check your program eligibility.\n\n` +
        `I strictly focus on Songa Scholars Foundation and this system.`,
      actions: [
        { type: "open_form", label: "Subscribe to Newsletter", form: "newsletter" },
        { type: "open_form", label: "Register for an Event", form: "event_rsvp" },
        { type: "open_form", label: "Send a Message", form: "contact_enquiry" },
      ],
      followUps: [
        "What programs does Songa offer?",
        "Check if I'm eligible (age 16)",
        "Explain all platform roles",
      ],
    };
  }

  // 2. Strict Scope Gatekeeper
  if (!isQueryInSongaScope(q, db)) {
    return buildOutOfScopeResponse();
  }

  // 3. Direct Action: Newsletter subscription
  if (/\b(newsletter|subscribe|mailing list)\b/i.test(q)) {
    const emailMatch = rawQuery.match(EMAIL_PATTERN);
    if (emailMatch) {
      const email = emailMatch[0].toLowerCase();
      await contentService.subscribeNewsletter(email);
      return {
        text: `Done! **${email}** has been subscribed to the Songa Scholars Foundation newsletter (saved in this demo — no real email is delivered).`,
        executions: [
          {
            tool: "subscribe_newsletter",
            status: "success",
            summary: `Subscribed ${email} to Songa newsletter`,
          },
        ],
        links: [{ label: "News & Stories", href: "/news" }],
        followUps: ["Show upcoming events", "Show open opportunities"],
      };
    }

    return {
      text: "I can subscribe you to the Songa newsletter right here. Enter your email below and confirm consent:",
      inlineForm: { kind: "newsletter" },
      links: [{ label: "News & Stories", href: "/news" }],
    };
  }

  // 4. Direct Action: Notify Me for 2027 planned courses
  if (
    /\b(notify me|waitlist|remind me|alert me)\b/i.test(q) ||
    ((q.includes("public speaking") || q.includes("career readiness") || q.includes("2027")) &&
      /\b(sign up|join|register|interest|notify)\b/i.test(q))
  ) {
    const plannedOpps = db.opportunities.filter((o) => o.status === "coming_soon");
    const matched = findMatchingOpportunity(q, db);
    const targetOpp =
      matched && matched.status === "coming_soon" ? matched : plannedOpps[0];
    const emailMatch = rawQuery.match(EMAIL_PATTERN);

    if (emailMatch && targetOpp) {
      const email = emailMatch[0].toLowerCase();
      await opportunitiesService.registerNotifyMe(targetOpp.id, email);
      return {
        text: `You're on the 2027 Notify Me list! **${email}** will be tracked for **${targetOpp.title}** (planned for 2027 under Songa Leadership Academy).`,
        executions: [
          {
            tool: "notify_opportunity",
            status: "success",
            summary: `Added ${email} to 2027 Notify Me for ${targetOpp.title}`,
          },
        ],
        links: [
          { label: targetOpp.title, href: `/opportunities/${targetOpp.slug}` },
          { label: "Songa Leadership Academy", href: "/programs/leadership-academy" },
        ],
      };
    }

    return {
      text:
        "Both the **Communication and Public Speaking Course** and the **Career Readiness Program** are **planned for 2027** under Songa Leadership Academy (not yet active). Register your email below and I will add you to the Notify Me waitlist right now:",
      inlineForm: {
        kind: "notify_2027",
        preset: { opportunityId: targetOpp?.id },
      },
      links: plannedOpps.map((o) => ({
        label: `${o.title} (Planned 2027)`,
        href: `/opportunities/${o.slug}`,
      })),
    };
  }

  // 5. Direct Action: Event Registration / RSVP
  if (
    /\b(rsvp|register for|book|attend|sign up for)\b/i.test(q) &&
    /\b(event|session|workshop|forum|dialogue|showcase|orientation)\b/i.test(q)
  ) {
    const matchedEvent = findMatchingEvent(q, db);
    const upcoming = db.events.filter((e) => e.status === "upcoming");
    return {
      text: matchedEvent
        ? `I can register you right here for **${matchedEvent.title}** (${matchedEvent.date}, ${matchedEvent.startTime}–${matchedEvent.endTime} Kigali time · ${matchedEvent.location}). Complete the quick form below:`
        : "I can register you for any upcoming Songa event right here. Select an event and enter your details below:",
      inlineForm: {
        kind: "event_rsvp",
        preset: { eventId: matchedEvent?.id ?? upcoming[0]?.id },
      },
      links: matchedEvent
        ? [{ label: "View Event Page", href: `/events/${matchedEvent.slug}` }]
        : [{ label: "Browse All Events", href: "/events" }],
    };
  }

  // 6. Direct Action: Scrunchies Order Enquiry
  if (
    /\b(order|buy|purchase)\b/i.test(q) &&
    /\b(scrunchie|scrunchies|shop)\b/i.test(q)
  ) {
    const availableProducts = db.products.filter((p) => p.status === "available");
    return {
      text:
        `Songa's **Girls' Scrunchies Shop** is a social enterprise under Songa Girls Initiative supporting our financial sustainability (showcase & enquiry only — no online payments). I can submit an order enquiry for you right here, or you can browse the shop page:`,
      inlineForm: {
        kind: "scrunchies_order",
        preset: { productId: availableProducts[0]?.id },
      },
      links: [{ label: "Open Girls' Scrunchies Shop", href: "/shop" }],
      actions: [{ type: "navigate", label: "Go to Shop Page", href: "/shop" }],
    };
  }

  // 7. Direct Action: Send Contact Message / Host Career Compass at School
  if (
    /\b(send a message|message songa|contact form|submit enquiry|send enquiry|request a school visit|host career compass|host a career compass)\b/i.test(
      q
    )
  ) {
    const topic: ContactMessage["topic"] = q.includes("career compass") || q.includes("school")
      ? "Programs"
      : q.includes("partner")
      ? "Partnership"
      : q.includes("volunteer") || q.includes("mentor")
      ? "Volunteering"
      : "General";
    return {
      text:
        topic === "Programs"
          ? `Yes! Secondary schools can host a **Career Compass** career guidance session. Submit your request below (saved directly to Songa's inbox), or email **${brandConfig.email}**:`
          : `I can send your message directly to the ${brandConfig.organizationName} team right here, or you can email **${brandConfig.email}**:`,
      inlineForm: {
        kind: "contact_enquiry",
        preset: { topic },
      },
      links: [{ label: "Open Contact Page", href: `/contact?topic=${encodeURIComponent(topic)}` }],
    };
  }

  // 8. Explicit Navigation Intent (Agentic Auto-Navigate!)
  if (NAVIGATION_VERB_PATTERN.test(q)) {
    // Check signed-in user's own dashboard
    if (/\b(my dashboard|my portal|my account|dashboard)\b/i.test(q)) {
      const requestedRole = findMatchingRole(q);
      if (requestedRole) {
        const def = ROLES_CONFIG[requestedRole];
        if (activeUser && activeUser.role === requestedRole) {
          return {
            text: `Navigating you to your **${def.label}** dashboard (${def.baseRoute}).`,
            autoNavigate: { href: def.baseRoute, label: `${def.label} Dashboard` },
            executions: [
              {
                tool: "navigate",
                status: "success",
                summary: `Navigated to ${def.baseRoute}`,
              },
            ],
            links: [{ label: `Open ${def.label} Dashboard`, href: def.baseRoute }],
          };
        }
        return {
          text: `The **${def.label}** portal (${def.baseRoute}) requires signing in as a ${def.label}. ${
            siteConfig.demoMode
              ? "In Demo Mode, you can switch directly into this demo role with one click below, or sign in via /login."
              : "Please sign in to access this portal."
          }`,
          links: [{ label: "Sign In", href: "/login" }],
          actions: siteConfig.demoMode
            ? [{ type: "switch_demo_role", label: `Enter ${def.shortLabel} Demo Portal`, role: requestedRole }]
            : [{ type: "navigate", label: "Go to Sign In", href: "/login" }],
        };
      }

      if (activeUser) {
        const base = getDashboardBaseRoute(activeUser.role);
        return {
          text: `Taking you straight to your **${ROLES_CONFIG[activeUser.role].label}** dashboard.`,
          autoNavigate: { href: base, label: `${ROLES_CONFIG[activeUser.role].shortLabel} Dashboard` },
          executions: [
            {
              tool: "navigate",
              status: "success",
              summary: `Navigated to ${base}`,
            },
          ],
          links: [{ label: "Open Dashboard", href: base }],
        };
      }

      return {
        text: "You are not currently signed in. I'm taking you to the **Sign In** page where you can log in or explore any of the 9 role portals.",
        autoNavigate: { href: "/login", label: "Sign In" },
        executions: [
          {
            tool: "navigate",
            status: "success",
            summary: "Navigated to /login",
          },
        ],
        links: [
          { label: "Sign In", href: "/login" },
          { label: "Create Account", href: "/register" },
        ],
      };
    }

    // Check specific opportunity or event navigation
    const specificOpp = findMatchingOpportunity(q, db);
    if (specificOpp && (q.includes("opportunity") || q.includes("apply") || q.includes(specificOpp.title.toLowerCase()))) {
      const href = `/opportunities/${specificOpp.slug}`;
      return {
        text: `Opening **${specificOpp.title}** for you now.`,
        autoNavigate: { href, label: specificOpp.title },
        executions: [{ tool: "navigate", status: "success", summary: `Navigated to ${href}` }],
        links: [{ label: specificOpp.title, href }],
      };
    }

    // Check public route shortcuts (most specific first)
    const matchedShortcut = PUBLIC_ROUTE_SHORTCUTS.find((route) =>
      matchesAny(q, route.keywords)
    );
    if (matchedShortcut) {
      const alreadyHere = pathname === matchedShortcut.href;
      return {
        text: alreadyHere
          ? `You are already on **${matchedShortcut.label}** (${matchedShortcut.href}). Let me know what you'd like to know or do on this page!`
          : `Navigating you to **${matchedShortcut.label}** now.`,
        autoNavigate: alreadyHere
          ? undefined
          : { href: matchedShortcut.href, label: matchedShortcut.label },
        executions: [
          {
            tool: "navigate",
            status: alreadyHere ? "info" : "success",
            summary: alreadyHere
              ? `Already viewing ${matchedShortcut.href}`
              : `Navigated to ${matchedShortcut.href}`,
          },
        ],
        links: [{ label: matchedShortcut.label, href: matchedShortcut.href }],
        followUps: ["What programs does Songa offer?", "Show open opportunities"],
      };
    }
  }

  // 9. Signed-in Account / Status Queries
  if (
    /\b(my status|my applications|my profile|my notifications|who am i|logged in as|my enrollments|my account)\b/i.test(
      q
    )
  ) {
    if (!session || !activeUser) {
      return {
        text: "You are browsing as a **public visitor** (not signed in). Sign in or create an Applicant account to track applications, upload documents, or access your role dashboard.",
        links: [
          { label: "Sign In", href: "/login" },
          { label: "Create Account", href: "/register" },
        ],
        actions: siteConfig.demoMode
          ? [
              { type: "switch_demo_role", label: "Try Applicant Demo", role: "applicant" },
              { type: "switch_demo_role", label: "Try Participant Demo", role: "participant" },
            ]
          : undefined,
      };
    }

    const roleDef = ROLES_CONFIG[activeUser.role];
    const myApps = db.applications.filter((a) => a.applicantId === activeUser.id);
    const unreadNotifs = db.notifications.filter(
      (n) => n.userId === activeUser.id && !n.read
    ).length;
    const myEnrollments = db.enrollments.filter(
      (e) => e.participantId === activeUser.id
    );

    const lines = [
      `You are signed in as **${activeUser.firstName} ${activeUser.lastName}** (**${roleDef.label}** · ${activeUser.email}).`,
      `• Unread notifications: **${unreadNotifs}**`,
    ];
    if (myApps.length > 0) {
      lines.push(
        `• Your applications (${myApps.length}): ${myApps
          .map((a) => `${a.reference} (${a.status.replace(/_/g, " ")})`)
          .join(", ")}`
      );
    }
    if (myEnrollments.length > 0) {
      lines.push(`• Active cohort enrollments: **${myEnrollments.length}**`);
    }

    return {
      text: lines.join("\n"),
      links: [
        { label: `Open ${roleDef.shortLabel} Dashboard`, href: roleDef.baseRoute },
        ...roleDef.navItems.slice(1, 4).map((item) => ({
          label: item.label,
          href: item.href,
        })),
      ],
      actions: [
        { type: "navigate", label: `Go to ${roleDef.shortLabel} Dashboard`, href: roleDef.baseRoute },
      ],
    };
  }

  // 10. Eligibility / Age / Under-18 / Minor Consent Checker
  const detectedAge = extractAge(q);
  const asksEligibility =
    detectedAge !== null ||
    /\b(eligible|eligibility|who can join|who can apply|age limit|age range|under 18|minor|guardian|parent|15-35|15–35|boys|men|women|girls only)\b/i.test(
      q
    );

  if (asksEligibility) {
    const isFemale = /\b(girl|woman|female|lady|sister)\b/i.test(q);
    const isMale = /\b(boy|man|male|guy)\b/i.test(q);
    const openOpps = db.opportunities.filter(
      (o) => o.status === "open" || o.status === "closing_soon"
    );

    if (detectedAge !== null) {
      if (detectedAge < brandConfig.ageRange.min) {
        return {
          text: `Songa programs serve young Africans aged **${brandConfig.ageRange.min}–${brandConfig.ageRange.max}**. At age **${detectedAge}**, you are not yet eligible to apply, but you can follow our public news, events, and resources and apply once you turn ${brandConfig.ageRange.min}!`,
          executions: [
            {
              tool: "check_eligibility",
              status: "info",
              summary: `Checked eligibility for age ${detectedAge} (below ${brandConfig.ageRange.min}–${brandConfig.ageRange.max})`,
            },
          ],
          links: [
            { label: "About Songa", href: "/about" },
            { label: "FAQ", href: "/faq" },
          ],
        };
      }
      if (detectedAge > brandConfig.ageRange.max) {
        return {
          text: `Songa participant programs serve young Africans aged **${brandConfig.ageRange.min}–${brandConfig.ageRange.max}**. At age **${detectedAge}**, you can still make a huge impact as a **Volunteer Mentor**, **Career Compass Speaker**, or **Partner**!`,
          executions: [
            {
              tool: "check_eligibility",
              status: "info",
              summary: `Checked eligibility for age ${detectedAge} (recommended Mentor/Partner path)`,
            },
          ],
          links: [
            { label: "Get Involved", href: "/get-involved" },
            { label: "Contact Us", href: "/contact?topic=Volunteering" },
          ],
          actions: [
            {
              type: "open_form",
              label: "Send Volunteer / Mentor Enquiry",
              form: "contact_enquiry",
              preset: { topic: "Volunteering" },
            },
          ],
        };
      }

      const needsConsent = detectedAge <= brandConfig.ageRange.minorUpperBound;
      const matchingOpps = openOpps.filter((o) => {
        if (detectedAge < o.ageMin || detectedAge > o.ageMax) return false;
        if (isMale && o.genderFocus === "female") return false;
        return true;
      });

      const genderNote = isMale
        ? "You are eligible for **Songa Leadership Academy** activities (Leadership Academy Bootcamp, Career Compass). Note that **Songa Girls Initiative** activities (like Tech Sisters) are specifically for girls and young women."
        : isFemale
        ? "You are eligible for **both** **Songa Leadership Academy** and **Songa Girls Initiative** (including Tech Sisters and Girls' Scrunchies Entrepreneurship Circle)!"
        : "You are eligible for **Songa Leadership Academy** (open to young men and women), and girls/young women are also eligible for **Songa Girls Initiative** (including Tech Sisters).";

      const consentNote = needsConsent
        ? `\n\n**Minor Safeguarding Requirement (Ages 15–17):** Because you are under 18, **written parent/guardian consent** is required when registering and applying.`
        : "";

      return {
        text: `Yes! At age **${detectedAge}**, you fall within Songa's **15–35** age range.\n\n${genderNote}${consentNote}\n\n**Matching open opportunities (${matchingOpps.length}):**\n${matchingOpps
          .slice(0, 4)
          .map((o) => `• ${o.title} (${o.status === "closing_soon" ? "Closing Soon" : "Open"})`)
          .join("\n")}`,
        executions: [
          {
            tool: "check_eligibility",
            status: "success",
            summary: `Eligible (age ${detectedAge}${needsConsent ? ", guardian consent required" : ""}) — ${matchingOpps.length} matching openings`,
          },
        ],
        links: [
          ...matchingOpps.slice(0, 3).map((o) => ({
            label: o.title,
            href: `/opportunities/${o.slug}`,
          })),
          ...(needsConsent ? [{ label: "Safeguarding Policy", href: "/safeguarding" }] : []),
        ],
        actions: [{ type: "navigate", label: "Browse All Opportunities", href: "/opportunities" }],
      };
    }

    return {
      text:
        `**Who can join ${brandConfig.organizationName}?**\n\n` +
        `• **Age range:** Young Africans aged **15–35**, particularly those from humble backgrounds who are willing to learn, grow, and prepare for meaningful opportunities.\n` +
        `• **Under 18 (ages 15–17):** Welcome to apply with **parent or guardian consent**.\n` +
        `• **Program focus:** **Songa Leadership Academy** is open to both young men and women; **Songa Girls Initiative** (including Tech Sisters) is specifically for girls and young women.`,
      links: [
        { label: "View Open Opportunities", href: "/opportunities" },
        { label: "Safeguarding Statement", href: "/safeguarding" },
        { label: "Create Applicant Account", href: "/register" },
      ],
      followUps: ["Check eligibility for age 16", "Show open opportunities", "Do I need to pay to apply?"],
    };
  }

  // 11. 2027 Planned Courses (Strictly labeled Planned for 2027!)
  if (/\b(2027|public speaking|career readiness)\b/i.test(q)) {
    const plannedActivities = db.activities.filter((a) => a.status === "planned");
    const plannedOpps = db.opportunities.filter((o) => o.status === "coming_soon");
    return {
      text:
        `Two new courses under **Songa Leadership Academy** are **planned for 2027** (not currently active):\n\n` +
        plannedActivities
          .map((a) => `• **${a.name}** *(Planned 2027)* — ${a.description}`)
          .join("\n") +
        `\n\nYou can join the **Notify Me** waitlist right now to be informed when applications open in 2027.`,
      links: plannedOpps.map((o) => ({
        label: `${o.title} (Coming 2027)`,
        href: `/opportunities/${o.slug}`,
      })),
      actions: [
        {
          type: "open_form",
          label: "Join 2027 Notify Me List",
          form: "notify_2027",
          preset: { opportunityId: plannedOpps[0]?.id },
        },
      ],
    };
  }

  // 12. Specific Sub-brands & Programs (Leadership Academy, Girls Initiative, Tech Sisters, Career Compass, Bootcamp)
  if (/\b(leadership academy|bootcamp|career compass)\b/i.test(q)) {
    const program = db.programs.find((p) => p.slug === "leadership-academy");
    const acts = db.activities.filter((a) => a.programId === "prg_leadership_academy");
    return {
      text:
        `**${program?.name ?? "Songa Leadership Academy"}**\n` +
        `*Mission:* ${program?.mission}\n` +
        `*Audience:* ${program?.audience}\n\n` +
        `${program?.description}\n\n` +
        `**Activities:**\n` +
        acts
          .map(
            (a) =>
              `• **${a.name}** (${a.status === "planned" ? `Planned ${a.plannedYear ?? 2027}` : "Active"}) — ${a.description}`
          )
          .join("\n"),
      links: [
        { label: "Songa Leadership Academy Page", href: "/programs/leadership-academy" },
        { label: "Apply for Leadership Bootcamp", href: "/opportunities/leadership-academy-bootcamp-next-cohort" },
        { label: "Request Career Compass Visit", href: "/opportunities/career-compass-school-visit-request" },
      ],
      actions: [
        { type: "navigate", label: "Open Leadership Academy", href: "/programs/leadership-academy" },
        {
          type: "open_form",
          label: "Request School Visit",
          form: "contact_enquiry",
          preset: { topic: "Programs" },
        },
      ],
    };
  }

  if (/\b(girls initiative|tech sisters)\b/i.test(q)) {
    const program = db.programs.find((p) => p.slug === "girls-initiative");
    const acts = db.activities.filter((a) => a.programId === "prg_girls_initiative");
    return {
      text:
        `**${program?.name ?? "Songa Girls Initiative"}**\n` +
        `*Mission:* ${program?.mission}\n` +
        `*Audience:* ${program?.audience}\n\n` +
        `${program?.description}\n\n` +
        `**Activities:**\n` +
        acts.map((a) => `• **${a.name}** (Active) — ${a.description}`).join("\n"),
      links: [
        { label: "Songa Girls Initiative Page", href: "/programs/girls-initiative" },
        { label: "Tech Sisters Web Dev Cohort", href: "/opportunities/tech-sisters-web-development-cohort" },
        { label: "Girls' Scrunchies Shop", href: "/shop" },
      ],
      actions: [
        { type: "navigate", label: "Open Girls Initiative", href: "/programs/girls-initiative" },
        { type: "navigate", label: "Visit Scrunchies Shop", href: "/shop" },
      ],
    };
  }

  if (/\b(program|programs|activities|what do you offer|courses)\b/i.test(q)) {
    return {
      text:
        `${brandConfig.organizationName} runs **two flagship programs** in ${brandConfig.location}:\n\n` +
        `1. **Songa Leadership Academy** *(young men & women, 15–35)*\n` +
        `   • Active: **Leadership Academy Bootcamp** & **Career Compass** (secondary school sessions)\n` +
        `   • Planned for 2027: **Communication and Public Speaking Course** & **Career Readiness Program**\n\n` +
        `2. **Songa Girls Initiative** *(girls & young women, 15–35)*\n` +
        `   • Active: **Tech Sisters** (front-end & back-end web development) & **Girls' Scrunchies Business** (financial sustainability enterprise)`,
      links: [
        { label: "Programs Overview", href: "/programs" },
        { label: "Songa Leadership Academy", href: "/programs/leadership-academy" },
        { label: "Songa Girls Initiative", href: "/programs/girls-initiative" },
      ],
      actions: [{ type: "navigate", label: "Explore Programs", href: "/programs" }],
      followUps: ["Show open opportunities", "Tell me about Tech Sisters", "When do the 2027 courses start?"],
    };
  }

  // 13. Opportunities & How to Apply
  if (/\b(opportunity|opportunities|apply|openings|cohort|cohorts|deadline|deadlines)\b/i.test(q)) {
    const open = db.opportunities.filter(
      (o) => o.status === "open" || o.status === "closing_soon"
    );
    const comingSoon = db.opportunities.filter((o) => o.status === "coming_soon");

    return {
      text:
        `There are currently **${open.length} open/closing-soon opportunities** and **${comingSoon.length} planned 2027 courses**:\n\n` +
        open
          .map(
            (o) =>
              `• **${o.title}** — *${o.status === "closing_soon" ? "Closing Soon" : "Open"}* · ${o.location} · Ages ${o.ageMin}–${o.ageMax}`
          )
          .join("\n") +
        `\n\nTo apply, open any opportunity below or create an **Applicant** account at \`/register\`.`,
      links: [
        ...open.slice(0, 4).map((o) => ({
          label: o.title,
          href: `/opportunities/${o.slug}`,
        })),
        { label: "All Opportunities", href: "/opportunities" },
      ],
      actions: [
        { type: "navigate", label: "Open Opportunities Page", href: "/opportunities" },
        { type: "navigate", label: "Create Applicant Account", href: "/register" },
      ],
      followUps: ["Check if I'm eligible (age 16)", "Do I need to pay to apply?"],
    };
  }

  // 14. Events
  if (/\b(event|events|workshop|info session|calendar|upcoming)\b/i.test(q)) {
    const upcoming = db.events
      .filter((e) => e.status === "upcoming")
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      text:
        `There are **${upcoming.length} upcoming Songa events** (all times in **Africa/Kigali**):\n\n` +
        upcoming
          .slice(0, 5)
          .map(
            (e) =>
              `• **${e.title}** — ${e.date} (${e.startTime}–${e.endTime}) · ${e.location}${
                typeof e.capacity === "number"
                  ? ` · ${Math.max(0, e.capacity - e.registrations)} spots left`
                  : ""
              }`
          )
          .join("\n") +
        `\n\nYou can register directly inside this chat or view event pages to download an \`.ics\` calendar invite.`,
      links: [
        ...upcoming.slice(0, 3).map((e) => ({
          label: e.title,
          href: `/events/${e.slug}`,
        })),
        { label: "All Events", href: "/events" },
      ],
      actions: [
        { type: "open_form", label: "Register for an Event", form: "event_rsvp" },
        { type: "navigate", label: "Go to Events Page", href: "/events" },
      ],
    };
  }

  // 15. Girls' Scrunchies Shop
  if (/\b(scrunchie|scrunchies|shop|store|product|products|price|rwf|merch)\b/i.test(q)) {
    const available = db.products.filter((p) => p.status === "available");
    return {
      text:
        `The **Girls' Scrunchies Business** (under Songa Girls Initiative) is a social enterprise supporting Songa Scholars Foundation's financial sustainability.\n\n` +
        `**Available products (${available.length}):**\n` +
        available
          .map(
            (p) =>
              `• **${p.name}** (${p.colour}) — **${formatRwf(p.priceRwf)}** (${p.stock} in stock)`
          )
          .join("\n") +
        `\n\nNote: Showcase & order enquiry only (no online payments). Send an order enquiry right here or email **${brandConfig.email}**.`,
      links: [{ label: "Girls' Scrunchies Shop", href: "/shop" }],
      actions: [
        { type: "open_form", label: "Place Scrunchies Enquiry", form: "scrunchies_order" },
        { type: "navigate", label: "Open Shop Page", href: "/shop" },
      ],
    };
  }

  // 16. News & Stories
  if (/\b(news|story|stories|article|articles|blog|updates)\b/i.test(q)) {
    const published = db.articles.filter((a) => a.status === "published").slice(0, 4);
    return {
      text:
        `Here are the latest published stories from **Songa Communications**:\n\n` +
        published
          .map((a) => `• **${a.title}** *(${a.category})*`)
          .join("\n"),
      links: [
        ...published.map((a) => ({ label: a.title, href: `/news/${a.slug}` })),
        { label: "All News & Stories", href: "/news" },
      ],
      actions: [{ type: "navigate", label: "Open News & Stories", href: "/news" }],
    };
  }

  // 17. Get Involved / Volunteer / Mentor / Partner / School Hosting
  if (/\b(get involved|volunteer|volunteering|mentor|mentorship|partner|partnership|donate|support|school)\b/i.test(q)) {
    const isSchool = q.includes("school");
    return {
      text: isSchool
        ? `Yes! Secondary schools in Rwanda can host a **Career Compass** career guidance session for students. You can submit a request right here (topic: **Programs**), apply via the Career Compass opportunity, or email **${brandConfig.email}**.`
        : `You can support **${brandConfig.organizationName}** in several meaningful ways:\n\n` +
          `• **Volunteer or Mentor** — guide young Africans in Kigali or online.\n` +
          `• **Partner with Songa** — collaborate on youth preparation, venues, or school outreach.\n` +
          `• **Host Career Compass** — invite Songa to your secondary school.\n` +
          `• **Support Sustainability** — order from the **Girls' Scrunchies Shop**.`,
      links: [
        { label: "Get Involved", href: "/get-involved" },
        { label: "Partner with Songa", href: "/get-involved#partner" },
        { label: "Volunteer Mentor Opportunity", href: "/opportunities/volunteer-mentor-leadership-academy" },
        { label: "Girls' Scrunchies Shop", href: "/shop" },
      ],
      actions: [
        {
          type: "open_form",
          label: isSchool ? "Request Career Compass Visit" : "Send Get Involved Enquiry",
          form: "contact_enquiry",
          preset: { topic: isSchool ? "Programs" : q.includes("partner") ? "Partnership" : "Volunteering" },
        },
        { type: "navigate", label: "Open Get Involved", href: "/get-involved" },
      ],
    };
  }

  // 18. Fees / Cost
  if (/\b(fee|fees|cost|free|pay|tuition|scholarship)\b/i.test(q)) {
    return {
      text: `Each opportunity page states its specific requirements and participation details. If anything is unclear about fees or costs, contact Songa directly at **${brandConfig.email}**.`,
      links: [
        { label: "Open Opportunities", href: "/opportunities" },
        { label: "FAQ", href: "/faq" },
        { label: "Contact Us", href: "/contact" },
      ],
    };
  }

  // 19. Safeguarding / Privacy / Terms / Accessibility / Testimonials
  if (/\b(safeguarding|privacy|terms|accessibility|testimonial|testimonials|consent)\b/i.test(q)) {
    return {
      text:
        `**Songa Safeguarding & Platform Policies:**\n\n` +
        `• **Minors (ages 15–17):** Parent or guardian consent is required for registration and applications.\n` +
        `• **Testimonials Safeguarding:** Minors' testimonials are never published. Adult testimonials require both recorded written consent and Songa leadership verification.\n` +
        `• **Privacy, Terms & Accessibility:** Songa follows WCAG 2.2 AA accessibility practices and strict data hygiene (demo passwords are never stored in browser storage).`,
      links: [
        { label: "Safeguarding Statement", href: "/safeguarding" },
        { label: "Privacy Notice", href: "/privacy" },
        { label: "Terms of Use", href: "/terms" },
        { label: "Accessibility Statement", href: "/accessibility" },
      ],
    };
  }

  // 20. Platform Roles, Portals, Auth (Login / Register / Password)
  const matchedRole = findMatchingRole(q);
  if (
    matchedRole ||
    /\b(portal|portals|dashboard|roles|role|login|log in|sign in|register|sign up|password|demo)\b/i.test(
      q
    )
  ) {
    if (matchedRole) {
      const def = ROLES_CONFIG[matchedRole];
      return {
        text:
          `**${def.label} Portal** (\`${def.baseRoute}\`)\n` +
          `*Scope:* ${def.programScopeLabel}\n\n` +
          `${def.description}\n\n` +
          `**Key sections:** ${def.navItems.map((n) => n.label).join(" · ")}`,
        links: [
          { label: "Sign In", href: "/login" },
          ...(activeUser?.role === matchedRole
            ? [{ label: `Open ${def.label} Dashboard`, href: def.baseRoute }]
            : []),
        ],
        actions: siteConfig.demoMode
          ? [
              {
                type: "switch_demo_role",
                label: `Open ${def.shortLabel} Demo Portal`,
                role: matchedRole,
              },
            ]
          : [{ type: "navigate", label: "Go to Sign In", href: "/login" }],
      };
    }

    if (/\b(password|forgot|reset)\b/i.test(q)) {
      return {
        text: "Need to reset your password? Visit the **Forgot Password** page to request a reset link, or sign in at `/login`.",
        links: [
          { label: "Forgot Password", href: "/forgot-password" },
          { label: "Sign In", href: "/login" },
        ],
        actions: [{ type: "navigate", label: "Go to Password Reset", href: "/forgot-password" }],
      };
    }

    const allRoles = Object.values(ROLES_CONFIG);
    return {
      text:
        `The Songa platform includes **${allRoles.length} role-based portals** alongside the public website:\n\n` +
        allRoles
          .map((r) => `• **${r.label}** (\`${r.baseRoute}\`) — ${r.description}`)
          .join("\n") +
        `\n\nVisitors can sign in at \`/login\` or create a new **Applicant** account at \`/register\`.`,
      links: [
        { label: "Sign In", href: "/login" },
        { label: "Create Applicant Account", href: "/register" },
      ],
      actions: siteConfig.demoMode
        ? [
            { type: "switch_demo_role", label: "Try Applicant Portal", role: "applicant" },
            { type: "switch_demo_role", label: "Try Participant Portal", role: "participant" },
            { type: "navigate", label: "Go to Sign In", href: "/login" },
          ]
        : [{ type: "navigate", label: "Go to Sign In", href: "/login" }],
    };
  }

  // 21. Contact / Location / Socials
  if (/\b(contact|email|where|location|based|kigali|rwanda|address|linkedin|instagram|social|reach)\b/i.test(q)) {
    return {
      text:
        `**Contact ${brandConfig.organizationName}**\n\n` +
        `• **Location:** ${brandConfig.location} (Timezone: ${brandConfig.timezone})\n` +
        `• **Email:** ${brandConfig.email}\n` +
        `• **Social Media:** LinkedIn & Instagram for Songa Scholars Foundation, Songa Leadership Academy, and Songa Girls Initiative.\n\n` +
        `You can send a message right inside this chat or visit our Contact page.`,
      links: [
        { label: "Contact Us", href: "/contact" },
        { label: "FAQ", href: "/faq" },
      ],
      actions: [
        { type: "open_form", label: "Send a Message Now", form: "contact_enquiry" },
        { type: "navigate", label: "Open Contact Page", href: "/contact" },
      ],
    };
  }

  // 22. About Songa: Mission, Vision, Philosophy, Values, Six Gaps, Approach
  if (
    /\b(about|mission|vision|philosophy|values|core value|gaps|six gaps|outcomes|approach|what we do|why we exist|who we serve|songa)\b/i.test(
      q
    )
  ) {
    const c = db.publicContent;
    if (
      q.includes("value") &&
      !q.includes("mission") &&
      !q.includes("vision") &&
      !q.includes("about")
    ) {
      return {
        text:
          `**Songa's Five Core Values:**\n\n` +
          c.coreValues.map((v) => `• **${v.title}** — ${v.description}`).join("\n"),
        links: [{ label: "About Us", href: "/about" }],
      };
    }
    if (q.includes("gap")) {
      return {
        text:
          `**The Six Gaps Songa Bridges:**\n` +
          c.sixGaps.map((g) => `• ${g}`).join("\n") +
          `\n\n**Three Outcomes for Scholars:** ${c.threeOutcomes.join(" → ")}`,
        links: [
          { label: "About Us", href: "/about" },
          { label: "Our Programs", href: "/programs" },
        ],
      };
    }
    if (
      q.includes("philosophy") &&
      !q.includes("mission") &&
      !q.includes("vision") &&
      !q.includes("about")
    ) {
      return {
        text:
          `**Our Philosophy: "${c.philosophy.title}"**\n\n${c.philosophy.text}\n\n**Five Principles:**\n` +
          c.philosophy.principles.map((p) => `• ${p}`).join("\n"),
        links: [{ label: "About Us", href: "/about" }],
      };
    }

    return {
      text:
        `**${brandConfig.organizationName}** (${brandConfig.location})\n` +
        `*Philosophy:* **${c.philosophy.title}**\n\n` +
        `• **Mission:** ${c.mission}\n` +
        `• **Vision:** ${c.vision}\n` +
        `• **Who we serve:** ${c.aboutStrip.whoWeServe.body}\n` +
        `• **Core Values:** ${c.coreValues.map((v) => v.title).join(", ")}`,
      links: [
        { label: "About Us", href: "/about" },
        { label: "Our Programs", href: "/programs" },
        { label: "FAQ", href: "/faq" },
      ],
      actions: [{ type: "navigate", label: "Read Full About Page", href: "/about" }],
      followUps: ["What programs does Songa offer?", "What are the six gaps Songa bridges?", "Show open opportunities"],
    };
  }

  // 22b. Explicit FAQ listing
  if (/\b(faq|frequently asked)\b/i.test(q)) {
    const topFaqs = db.publicContent.faq.slice(0, 5);
    return {
      text:
        `**Frequently Asked Questions (${db.publicContent.faq.length} topics):**\n\n` +
        topFaqs.map((f) => `• **${f.question}** — ${f.answer}`).join("\n"),
      links: [
        { label: "View Full FAQ Page", href: "/faq" },
        { label: "Contact Songa", href: "/contact" },
      ],
      actions: [{ type: "navigate", label: "Open FAQ Page", href: "/faq" }],
      followUps: [
        "Can a 16-year-old apply?",
        "Do I need to pay to apply?",
        "Can my school host a Career Compass session?",
      ],
    };
  }

  // 23. FAQ Direct Match Fallback (for any remaining Songa-scoped question)
  const qTokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  let bestFaq: { question: string; answer: string; score: number } | null = null;
  for (const item of db.publicContent.faq) {
    const hay = `${item.question} ${item.answer}`.toLowerCase();
    const score = qTokens.filter((t) => hay.includes(t)).length;
    if (score >= 2 && (!bestFaq || score > bestFaq.score)) {
      bestFaq = { question: item.question, answer: item.answer, score };
    }
  }

  if (bestFaq) {
    return {
      text: `**${bestFaq.question}**\n\n${bestFaq.answer}`,
      links: [
        { label: "View Full FAQ", href: "/faq" },
        { label: "Contact Songa", href: "/contact" },
      ],
    };
  }

  // Fallback for recognized Songa keywords that didn't hit a narrower branch
  return {
    text:
      `I can help with anything about **${brandConfig.organizationName}** and this platform! Choose a quick action below, or ask about our **programs**, **open opportunities**, **events**, **Girls' Scrunchies Shop**, **eligibility**, or **role portals**.`,
    links: [
      { label: "Our Programs", href: "/programs" },
      { label: "Open Opportunities", href: "/opportunities" },
      { label: "Events", href: "/events" },
      { label: "FAQ", href: "/faq" },
    ],
    actions: [
      { type: "open_form", label: "Subscribe to Newsletter", form: "newsletter" },
      { type: "open_form", label: "Send a Message", form: "contact_enquiry" },
    ],
    followUps: STARTER_PROMPTS.slice(0, 3),
  };
}
