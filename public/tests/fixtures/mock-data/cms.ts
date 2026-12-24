import { addDays, subDays } from "date-fns";
import type {
  Article,
  ContactMessage,
  Event,
  EventRegistration,
  NewsletterSubscriber,
  Testimonial,
} from "@/types";

export function createSeedCms(now: Date = new Date()): {
  events: Event[];
  eventRegistrations: EventRegistration[];
  articles: Article[];
  testimonials: Testimonial[];
  contactMessages: ContactMessage[];
  newsletterSubscribers: NewsletterSubscriber[];
} {
  // 10 Events: 6 upcoming, 4 past
  const events: Event[] = [
    {
      id: "evt_001",
      slug: "leadership-academy-info-session-sample",
      title: "Songa Leadership Academy Information Session (Sample)",
      category: "Info Session",
      description:
        "Learn how Songa Leadership Academy prepares young Africans aged 15–35 to recognize, pursue, and maximize opportunities.",
      date: addDays(now, 6).toISOString().slice(0, 10),
      startTime: "14:00",
      endTime: "15:30",
      location: "Online (Kigali Time)",
      mode: "online",
      capacity: 100,
      registrations: 34,
      status: "upcoming",
      programId: "prg_leadership_academy",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_002",
      slug: "tech-sisters-open-workshop-sample",
      title: "Tech Sisters Introductory Web Workshop (Sample)",
      category: "Tech Sisters",
      description:
        "An interactive session introducing girls and young women to web development foundations and Songa Girls Initiative.",
      date: addDays(now, 11).toISOString().slice(0, 10),
      startTime: "10:00",
      endTime: "13:00",
      location: "Kigali, Rwanda",
      mode: "in_person",
      capacity: 40,
      registrations: 28,
      status: "upcoming",
      programId: "prg_girls_initiative",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_003",
      slug: "career-compass-school-dialogue-sample",
      title: "Career Compass Secondary School Dialogue (Sample)",
      category: "Career Compass",
      description:
        "Guided career preparation conversation connecting secondary school learners with practical mentorship insights.",
      date: addDays(now, 16).toISOString().slice(0, 10),
      startTime: "14:30",
      endTime: "16:30",
      location: "Kigali Secondary School Partner (Sample)",
      mode: "in_person",
      capacity: 80,
      registrations: 52,
      status: "upcoming",
      programId: "prg_leadership_academy",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_004",
      slug: "preparation-before-opportunity-community-forum-sample",
      title: "Preparation Before Opportunity Community Forum (Sample)",
      category: "Community",
      description:
        "A community learning circle exploring ownership, service, and collaboration for youth in Kigali.",
      date: addDays(now, 22).toISOString().slice(0, 10),
      startTime: "15:00",
      endTime: "17:00",
      location: "Kigali, Rwanda",
      mode: "in_person",
      capacity: 60,
      registrations: 19,
      status: "upcoming",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_005",
      slug: "mentor-orientation-workshop-sample",
      title: "Volunteer Mentor Orientation Session (Sample)",
      category: "Workshop",
      description:
        "Orientation for prospective mentors interested in supporting Songa Scholars Foundation cohorts.",
      date: addDays(now, 29).toISOString().slice(0, 10),
      startTime: "17:00",
      endTime: "18:30",
      location: "Online (Kigali Time)",
      mode: "online",
      capacity: 50,
      registrations: 14,
      status: "upcoming",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_006",
      slug: "girls-scrunchies-pop-up-showcase-sample",
      title: "Girls' Scrunchies Sustainability Showcase (Sample)",
      category: "Community",
      description:
        "Meet the Songa Girls Initiative sustainability project and view handcrafted scrunchie collections.",
      date: addDays(now, 36).toISOString().slice(0, 10),
      startTime: "11:00",
      endTime: "15:00",
      location: "Kigali, Rwanda",
      mode: "in_person",
      capacity: 75,
      registrations: 22,
      status: "upcoming",
      programId: "prg_girls_initiative",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_007",
      slug: "past-leadership-bootcamp-kickoff-sample",
      title: "Leadership Academy Bootcamp Kickoff (Sample)",
      category: "Bootcamp",
      description: "Opening gathering for the sample Leadership Academy cohort.",
      date: subDays(now, 21).toISOString().slice(0, 10),
      startTime: "09:00",
      endTime: "13:00",
      location: "Kigali, Rwanda",
      mode: "in_person",
      capacity: 30,
      registrations: 25,
      status: "past",
      programId: "prg_leadership_academy",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_008",
      slug: "past-tech-sisters-html-css-day-sample",
      title: "Tech Sisters HTML & CSS Foundation Day (Sample)",
      category: "Tech Sisters",
      description: "Introductory front-end session for young women in Kigali.",
      date: subDays(now, 35).toISOString().slice(0, 10),
      startTime: "10:00",
      endTime: "14:00",
      location: "Kigali, Rwanda",
      mode: "in_person",
      capacity: 25,
      registrations: 20,
      status: "past",
      programId: "prg_girls_initiative",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_009",
      slug: "past-career-compass-visit-sample",
      title: "Career Compass School Outreach Session (Sample)",
      category: "Career Compass",
      description: "Sample past secondary school career guidance session.",
      date: subDays(now, 48).toISOString().slice(0, 10),
      startTime: "14:00",
      endTime: "16:00",
      location: "Kigali, Rwanda",
      mode: "in_person",
      capacity: 60,
      registrations: 58,
      status: "past",
      programId: "prg_leadership_academy",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
    {
      id: "evt_010",
      slug: "past-youth-preparedness-webinar-sample",
      title: "Youth Preparedness & Integrity Webinar (Sample)",
      category: "Workshop",
      description: "Online discussion on building character before pursuing major opportunities.",
      date: subDays(now, 64).toISOString().slice(0, 10),
      startTime: "16:00",
      endTime: "17:30",
      location: "Online",
      mode: "online",
      capacity: 120,
      registrations: 84,
      status: "past",
      coverImage: "/images/placeholder-program.svg",
      isDemo: true,
    },
  ];

  const eventRegistrations: EventRegistration[] = [
    {
      id: "evr_001",
      eventId: "evt_001",
      name: "Aline Uwase",
      email: "applicant@demo.songa.test",
      phone: "+250788100001",
      createdAt: subDays(now, 2).toISOString(),
    },
  ];

  // 12 Articles
  const articleCategories: Article["category"][] = [
    "Announcements",
    "Programs",
    "Opportunities",
    "Stories",
    "Tech Sisters",
    "Leadership",
  ];

  const articles: Article[] = [];
  const sampleTitles = [
    "Why Preparation Comes Before Opportunity",
    "Inside Songa Leadership Academy: Building Character and Clarity",
    "How Career Compass Supports Secondary School Students in Kigali",
    "Tech Sisters: Equipping Girls and Young Women in Web Development",
    "Girls' Scrunchies Business: Practical Enterprise & Sustainability",
    "Five Core Values Guiding Every Songa Scholar",
    "What We Look For in Songa Applicants Aged 15–35",
    "Planning Ahead: Two New Leadership Academy Courses Coming in 2027",
    "Multiplying Impact by Helping Others Grow",
    "How Schools and Mentors Can Collaborate with Songa",
    "Draft Story Template: Preparing for Community Service",
    "Scheduled Update: Upcoming Cohort Orientation Guide",
  ];

  for (let i = 1; i <= 12; i++) {
    const status: Article["status"] =
      i <= 9 ? "published" : i === 10 ? "scheduled" : i === 11 ? "draft" : "archived";
    const category = articleCategories[(i - 1) % articleCategories.length];
    articles.push({
      id: `art_${String(i).padStart(3, "0")}`,
      slug: `sample-article-${i}-${category.toLowerCase().replace(/\s+/g, "-")}`,
      title: `${sampleTitles[i - 1]} (Sample)`,
      excerpt:
        "Sample editorial update demonstrating how Songa Communications publishes news, program guides, and verified stories.",
      body: `Preparation Before Opportunity is at the heart of Songa Scholars Foundation in Kigali, Rwanda.\n\nSonga exists to bridge six critical gaps for young Africans aged 15–35: awareness of opportunities, adequate preparation, mentorship, guidance, skills, and networks.\n\nThis sample article illustrates the structured layout for Songa Communications. Replace this sample text with verified Songa stories and announcements through the Content Editor dashboard.`,
      category,
      coverImage: "/images/placeholder-program.svg",
      authorId: "usr_demo_content",
      authorPublicTitle: "Songa Communications",
      status,
      publishAt:
        status === "scheduled"
          ? addDays(now, 5).toISOString()
          : subDays(now, i * 4).toISOString(),
      isDemo: true,
    });
  }

  // 4 Testimonials — all verified: false, status: "pending", shown only in CMS
  const testimonials: Testimonial[] = [
    {
      id: "tst_001",
      personName: "Sample Participant A (Fictional)",
      role: "Leadership Academy Participant",
      quote:
        "Placeholder quote awaiting written verification and consent before any public display.",
      programId: "prg_leadership_academy",
      consentRecorded: false,
      verified: false,
      status: "pending",
    },
    {
      id: "tst_002",
      personName: "Sample Participant B (Fictional)",
      role: "Tech Sisters Learner",
      quote:
        "Placeholder quote demonstrating consent-gated publishing controls in the CMS.",
      programId: "prg_girls_initiative",
      consentRecorded: true,
      verified: false,
      status: "pending",
    },
    {
      id: "tst_003",
      personName: "Sample Minor Participant C (Fictional)",
      role: "Secondary School Learner (Minor)",
      quote:
        "Minors' testimonials are blocked from public publishing under Songa safeguarding rules.",
      programId: "prg_leadership_academy",
      consentRecorded: false,
      verified: false,
      isMinor: true,
      status: "pending",
    },
    {
      id: "tst_004",
      personName: "Sample Mentor D (Fictional)",
      role: "Volunteer Mentor",
      quote: "Placeholder mentor quote pending leadership verification.",
      programId: "prg_leadership_academy",
      consentRecorded: false,
      verified: false,
      status: "pending",
    },
  ];

  // 25 Contact messages
  const topics: ContactMessage["topic"][] = [
    "General",
    "Programs",
    "Partnership",
    "Volunteering",
    "Media",
    "Stories",
    "Scrunchies Order",
  ];
  const msgStatuses: ContactMessage["status"][] = [
    "new",
    "in_progress",
    "replied",
    "closed",
  ];
  const contactMessages: ContactMessage[] = [];
  for (let i = 1; i <= 25; i++) {
    const topic = topics[(i - 1) % topics.length];
    contactMessages.push({
      id: `ctm_${String(i).padStart(3, "0")}`,
      name: `Sample Enquirer ${i}`,
      email: `enquirer.${i}@demo.songa.test`,
      phone: `+2507884${String(10000 + i * 19).slice(0, 5)}`,
      subject: `${topic} enquiry #${i} (Demo)`,
      message:
        topic === "Scrunchies Order"
          ? "Hello Songa team, I would like to enquire about ordering scrunchies in Kigali."
          : `Sample contact message regarding ${topic} for demonstration purposes.`,
      topic,
      status: msgStatuses[(i - 1) % msgStatuses.length],
      createdAt: subDays(now, i).toISOString(),
      assignedTo: i % 2 === 0 ? "usr_demo_content" : undefined,
    });
  }

  // 40 Newsletter subscribers
  const newsletterSubscribers: NewsletterSubscriber[] = [];
  for (let i = 1; i <= 40; i++) {
    newsletterSubscribers.push({
      id: `subsc_${String(i).padStart(3, "0")}`,
      email: `subscriber.${i}@demo.songa.test`,
      subscribedAt: subDays(now, i * 2).toISOString(),
      status: i % 10 === 0 ? "unsubscribed" : "subscribed",
    });
  }

  return {
    events,
    eventRegistrations,
    articles,
    testimonials,
    contactMessages,
    newsletterSubscribers,
  };
}
