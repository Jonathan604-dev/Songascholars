export interface PublicContentState {
  hero: {
    eyebrow: string;
    headline: string;
    supportingText: string;
    primaryCtaLabel: string;
    primaryCtaHref: string;
    secondaryCtaLabel: string;
    secondaryCtaHref: string;
  };
  announcementBar: {
    enabled: boolean;
    text: string;
    linkLabel: string;
    linkHref: string;
  };
  aboutStrip: {
    whatWeDo: { title: string; body: string };
    whyWeExist: { title: string; body: string };
    whoWeServe: { title: string; body: string };
  };
  vision: string;
  mission: string;
  philosophy: {
    eyebrow: string;
    title: string;
    text: string;
    principles: string[];
  };
  sixGaps: string[];
  threeOutcomes: string[];
  coreValues: {
    id: string;
    title: string;
    description: string;
    icon: "Sunrise" | "ShieldCheck" | "HeartHandshake" | "Users" | "Award";
    proposedCopyNote: string;
  }[];
  approachPillars: {
    title: string;
    description: string;
  }[];
  featureFlags: {
    showTeamSection: boolean; // Hidden until verified Songa staff content is provided
    showHistorySection: boolean; // Hidden until verified Songa founding history is provided
  };
  faq: {
    id: string;
    question: string;
    answer: string;
    flagNote?: string;
  }[];
  lastEditedBy: string;
  lastEditedAt: string;
}

export const DEFAULT_PUBLIC_CONTENT: PublicContentState = {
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
      proposedCopyNote: "Proposed – confirm with Songa",
    },
    {
      id: "integrity",
      title: "Integrity",
      description: "We do what is right, honestly and consistently.",
      icon: "ShieldCheck",
      proposedCopyNote: "Proposed – confirm with Songa",
    },
    {
      id: "service",
      title: "Service",
      description: "We grow so that we can serve others and our communities.",
      icon: "HeartHandshake",
      proposedCopyNote: "Proposed – confirm with Songa",
    },
    {
      id: "collaboration",
      title: "Collaboration",
      description: "We achieve more by learning and working together.",
      icon: "Users",
      proposedCopyNote: "Proposed – confirm with Songa",
    },
    {
      id: "excellence",
      title: "Excellence",
      description: "We give our best in preparation and in everything we do.",
      icon: "Award",
      proposedCopyNote: "Proposed – confirm with Songa",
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
      flagNote: "Confirm fees policy with Songa.",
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
  lastEditedBy: "Songa Verified Specification",
  lastEditedAt: "2026-12-11T00:00:00.000Z",
};
