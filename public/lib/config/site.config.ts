export interface NavLinkItem {
  label: string;
  href: string;
  children?: { label: string; href: string; description?: string }[];
}

export const siteConfig = {
  siteName: "Songa Scholars Foundation",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://songascholars.org",
  demoMode: process.env.NEXT_PUBLIC_DEMO_MODE !== "false",
  defaultTitlePattern: "%s | Songa Scholars Foundation",
  defaultDescription:
    "Songa Scholars Foundation prepares young Africans aged 15–35 in Kigali, Rwanda for lives of purpose, service, and impact through leadership and skills development.",
  headerNav: [
    { label: "Home", href: "/" },
    { label: "About Us", href: "/about" },
    {
      label: "Our Programs",
      href: "/programs",
      children: [
        {
          label: "Programs Overview",
          href: "/programs",
          description: "Explore how Songa bridges gaps for young Africans.",
        },
        {
          label: "Songa Leadership Academy",
          href: "/programs/leadership-academy",
          description:
            "Leadership, personal development, and career guidance for young men and women.",
        },
        {
          label: "Songa Girls Initiative",
          href: "/programs/girls-initiative",
          description:
            "Practical skills and confidence for girls and young women.",
        },
      ],
    },
    { label: "Opportunities", href: "/opportunities" },
    { label: "Events", href: "/events" },
    { label: "News & Stories", href: "/news" },
    { label: "Contact Us", href: "/contact" },
  ] satisfies NavLinkItem[],
  footerNav: {
    explore: [
      { label: "About Us", href: "/about" },
      { label: "Our Programs", href: "/programs" },
      { label: "Opportunities", href: "/opportunities" },
      { label: "Events", href: "/events" },
      { label: "News & Stories", href: "/news" },
      { label: "FAQ", href: "/faq" },
    ],
    getInvolved: [
      { label: "Volunteer & Mentor", href: "/get-involved" },
      { label: "Partner with Songa", href: "/get-involved#partner" },
      { label: "Girls' Scrunchies Shop", href: "/shop" },
      { label: "Contact Us", href: "/contact" },
    ],
    legal: [
      { label: "Privacy Notice", href: "/privacy" },
      { label: "Terms of Use", href: "/terms" },
      { label: "Safeguarding", href: "/safeguarding" },
      { label: "Accessibility", href: "/accessibility" },
    ],
  },
  routeLabels: {
    "/": "Home",
    "/about": "About Us",
    "/programs": "Our Programs",
    "/programs/leadership-academy": "Songa Leadership Academy",
    "/programs/girls-initiative": "Songa Girls Initiative",
    "/opportunities": "Opportunities",
    "/events": "Events",
    "/news": "News & Stories",
    "/get-involved": "Get Involved",
    "/shop": "Girls' Scrunchies Shop",
    "/contact": "Contact Us",
    "/faq": "FAQ",
    "/privacy": "Privacy Notice",
    "/terms": "Terms of Use",
    "/safeguarding": "Safeguarding Statement",
    "/accessibility": "Accessibility Statement",
    "/dev/components": "Component Gallery",
  } as Record<string, string>,
} as const;
