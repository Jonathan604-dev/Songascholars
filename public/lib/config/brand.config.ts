export const brandConfig = {
  organizationName: "Songa Scholars Foundation",
  shortName: "Songa",
  location: "Kigali, Rwanda",
  email: "songascholars@gmail.com",
  philosophy: "Preparation Before Opportunity",
  mission: "To prepare young Africans to navigate life and opportunities.",
  vision:
    "A generation of prepared young Africans who lead with integrity, serve with compassion, solve meaningful problems, and create opportunities that transform their communities and the continent.",
  ageRange: {
    min: 15,
    max: 35,
    minorUpperBound: 17,
  },
  subBrands: [
    {
      id: "leadership-academy",
      name: "Songa Leadership Academy",
      mission:
        "Preparing young Africans to lead with clarity, confidence and purpose.",
    },
    {
      id: "girls-initiative",
      name: "Songa Girls Initiative",
      mission:
        "Equipping young women with the skills and confidence to create their own opportunities.",
    },
  ],
  colors: {
    brandBlue: "#14265B",
    brandOrange: "#EF863E",
    brandWhite: "#FFFFFF",
    bgLight: "#F5F6FA",
    border: "#E5E7EB",
    textMuted: "#64748B",
    textMain: "#1E293B",
    brandBlue900: "#0E1B42",
    brandBlue700: "#1F3A7A",
    brandBlue100: "#E6EAF4",
    brandOrange600: "#D9702A",
    brandOrange100: "#FDEEE3",
    success: "#15803D",
    warning: "#B45309",
    danger: "#B91C1C",
    info: "#1D4ED8",
    neutral: "#64748B",
  },
  chartPalette: ["#14265B", "#EF863E", "#1F3A7A", "#F4B183", "#64748B"] as const,
  logos: {
    officialPng: "/logo/Songa Scholars Foundation Logo.png",
    fullDark: "/logo/Songa Scholars Foundation Logo.png",
    fullLight: "/logo/Songa Scholars Foundation Logo.png",
    markDark: "/logo/Songa Scholars Foundation Logo.png",
    markLight: "/logo/Songa Scholars Foundation Logo.png",
  },
  socials: {
    linkedin: [
      {
        label: "Songa Scholars Foundation",
        url: "#", // TODO: Supply official LinkedIn URL
        comingSoon: true,
      },
      {
        label: "Songa Girls Initiative",
        url: "#", // TODO: Supply official LinkedIn URL
        comingSoon: true,
      },
      {
        label: "Songa Leadership Academy",
        url: "#", // TODO: Supply official LinkedIn URL
        comingSoon: true,
      },
    ],
    instagram: [
      {
        label: "Songa Scholars Foundation",
        url: "#", // TODO: Supply official Instagram handle/URL
        comingSoon: true,
      },
      {
        label: "Songa Girls Initiative",
        url: "#", // TODO: Supply official Instagram handle/URL
        comingSoon: true,
      },
      {
        label: "Songa Leadership Academy",
        url: "#", // TODO: Supply official Instagram handle/URL
        comingSoon: true,
      },
    ],
  },
  timezone: "Africa/Kigali",
  currency: "RWF",
  defaultCountryCode: "+250",
} as const;

export type BrandConfig = typeof brandConfig;
