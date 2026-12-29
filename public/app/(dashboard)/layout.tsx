import type { Metadata } from "next";
import { DepartmentContent } from "./DepartmentContent";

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
    <DepartmentContent>{children}</DepartmentContent>
  );
}
