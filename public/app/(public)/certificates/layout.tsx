import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Check a certificate",
  description: "Check that a Songa Scholars Foundation certificate is real, with its code.",
};

export default function CertificatesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
