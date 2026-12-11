import type { Metadata } from "next";
import { Lato, Merriweather } from "next/font/google";
import { Toaster } from "sonner";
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
  title: {
    default: siteConfig.siteName,
    template: siteConfig.defaultTitlePattern,
  },
  description: siteConfig.defaultDescription,
  icons: {
    icon: "/logo/Songa Scholars Foundation Logo.png",
  },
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
