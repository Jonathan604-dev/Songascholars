import type { Metadata } from "next";
import { DemoRoleSwitcher } from "@/components/shared/DemoRoleSwitcher";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function DashboardRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <DemoRoleSwitcher />
    </>
  );
}
