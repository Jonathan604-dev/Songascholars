import type { Metadata, Viewport } from "next";
import { Lato, Merriweather } from "next/font/google";
import { Toaster } from "sonner";
import { RouteHistoryTracker } from "@/components/auth/AuthBackButton";
import { RealtimeSyncProvider } from "@/components/providers/RealtimeSyncProvider";
import { siteConfig } from "@/lib/config/site.config";
import "./globals.css";

const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-merriweather",
  display: "swap",
});

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-lato",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  title: {
    default: `${siteConfig.siteName} | Preparation Before Opportunity`,
    template: siteConfig.defaultTitlePattern,
  },
  description: siteConfig.defaultDescription,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_RW",
    siteName: siteConfig.siteName,
    title: `${siteConfig.siteName} | Preparation Before Opportunity`,
    description: siteConfig.defaultDescription,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Songa Scholars Foundation — Preparation Before Opportunity",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.siteName} | Preparation Before Opportunity`,
    description: siteConfig.defaultDescription,
    images: ["/opengraph-image"],
  },
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#14265B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${merriweather.variable} ${lato.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-brand-white text-text-main font-sans">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <RouteHistoryTracker />
        <RealtimeSyncProvider />
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            className: "font-sans",
          }}
        />
      </body>
    </html>
  );
}
